-- Kudula Migration 003: Welcome Member Pass ("Passe de Membro Kudula") & Viral Referral System
-- Fully idempotent & Supabase PostgreSQL + RLS compatible.

-- 1. Atomic sequence for sequential member numbers (#0001, #0002, ...)
CREATE SEQUENCE IF NOT EXISTS public.kudula_member_number_seq AS INTEGER START WITH 1 INCREMENT BY 1 MINVALUE 1;

-- 2. Add columns idempotently
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS member_number INTEGER;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS referral_code VARCHAR(24);
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS referred_by VARCHAR(24) NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS referrals_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS welcome_card_seen BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Mandatory chronological backfill for existing users before enforcing NOT NULL + UNIQUE
DO $$
DECLARE
  rec RECORD;
  candidate_code VARCHAR(24);
  suffix_counter INTEGER;
  max_num INTEGER;
BEGIN
  -- Ensure sequence starts past any existing member_number values before backfilling NULL rows
  SELECT COALESCE(MAX(member_number), 0) INTO max_num FROM public.users;
  IF max_num > 0 THEN
    PERFORM setval('public.kudula_member_number_seq', max_num, TRUE);
  ELSE
    PERFORM setval('public.kudula_member_number_seq', 1, FALSE);
  END IF;

  -- Assign sequential member_number (1, 2, 3...) to existing users ordered strictly by oldest created_at
  FOR rec IN
    SELECT id FROM public.users WHERE member_number IS NULL ORDER BY created_at ASC, id ASC
  LOOP
    UPDATE public.users
    SET member_number = nextval('public.kudula_member_number_seq')
    WHERE id = rec.id AND member_number IS NULL;
  END LOOP;

  -- Sync sequence to continue from the next available member number
  SELECT COALESCE(MAX(member_number), 0) INTO max_num FROM public.users;
  IF max_num > 0 THEN
    PERFORM setval('public.kudula_member_number_seq', max_num, TRUE);
  END IF;

  -- Assign unique KUDU-XXXX referral_code to any existing users without one (keeping welcome_card_seen = FALSE)
  FOR rec IN
    SELECT id, email FROM public.users WHERE referral_code IS NULL OR trim(referral_code) = '' ORDER BY created_at ASC, id ASC
  LOOP
    suffix_counter := 0;
    LOOP
      candidate_code := 'KUDU-' || upper(substr(md5(rec.id || ':' || rec.email || ':' || suffix_counter::text), 1, 4));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.users WHERE referral_code = candidate_code);
      suffix_counter := suffix_counter + 1;
      IF suffix_counter > 20 THEN
        candidate_code := 'KUDU-' || upper(substr(md5(rec.id || ':' || clock_timestamp()::text), 1, 6));
        EXIT;
      END IF;
    END LOOP;

    UPDATE public.users
    SET referral_code = candidate_code
    WHERE id = rec.id AND (referral_code IS NULL OR trim(referral_code) = '');
  END LOOP;
END
$$;

-- 4. Set defaults, NOT NULL constraints & lookup indexes
ALTER TABLE public.users
  ALTER COLUMN member_number SET DEFAULT nextval('public.kudula_member_number_seq');
ALTER TABLE public.users
  ALTER COLUMN member_number SET NOT NULL;
ALTER TABLE public.users
  ALTER COLUMN referral_code SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_member_number_unique'
  ) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_member_number_unique UNIQUE (member_number);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_referral_code_unique'
  ) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_referral_code_unique UNIQUE (referral_code);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_referrals_count_non_negative'
  ) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_referrals_count_non_negative CHECK (referrals_count >= 0);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_users_referral_code_upper
  ON public.users (upper(referral_code));

CREATE INDEX IF NOT EXISTS idx_users_referred_by_upper
  ON public.users (upper(referred_by))
  WHERE referred_by IS NOT NULL;

-- 5. Row Level Security (RLS) & Immutability Guard for Member Pass fields
-- Allows an authenticated Supabase user to read only their own member pass metadata
-- and update ONLY welcome_card_seen = TRUE (never member_number, referral_code, or referrals_count).
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.kudula_guard_member_pass_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Restrict direct client-role updates via Supabase PostgREST ('authenticated')
  IF current_user = 'authenticated' THEN
    IF NEW.member_number IS DISTINCT FROM OLD.member_number THEN
      RAISE EXCEPTION 'member_number cannot be modified by client';
    END IF;
    IF NEW.referral_code IS DISTINCT FROM OLD.referral_code THEN
      RAISE EXCEPTION 'referral_code cannot be modified by client';
    END IF;
    IF NEW.referred_by IS DISTINCT FROM OLD.referred_by THEN
      RAISE EXCEPTION 'referred_by cannot be modified by client';
    END IF;
    IF NEW.referrals_count IS DISTINCT FROM OLD.referrals_count THEN
      RAISE EXCEPTION 'referrals_count cannot be modified by client';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'role cannot be modified by client';
    END IF;
    IF OLD.welcome_card_seen = TRUE AND NEW.welcome_card_seen = FALSE THEN
      RAISE EXCEPTION 'welcome_card_seen cannot be reverted to false';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_protect_member_pass ON public.users;
CREATE TRIGGER trg_users_protect_member_pass
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.kudula_guard_member_pass_update();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    -- Least-privilege column grants for direct Supabase authenticated reads & welcome_card_seen update only
    GRANT SELECT (
      id, email, name, institution, course_or_focus,
      member_number, referral_code, referred_by, referrals_count, welcome_card_seen, created_at
    ) ON public.users TO authenticated;
    GRANT UPDATE (welcome_card_seen) ON public.users TO authenticated;

    DROP POLICY IF EXISTS users_select_own_member_pass ON public.users;
    IF EXISTS (
      SELECT 1 FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'auth' AND p.proname = 'uid'
    ) THEN
      CREATE POLICY users_select_own_member_pass
        ON public.users
        FOR SELECT
        TO authenticated
        USING (auth.uid()::text = id);

      DROP POLICY IF EXISTS users_update_welcome_card_seen_only ON public.users;
      CREATE POLICY users_update_welcome_card_seen_only
        ON public.users
        FOR UPDATE
        TO authenticated
        USING (auth.uid()::text = id)
        WITH CHECK (auth.uid()::text = id AND welcome_card_seen = TRUE);
    END IF;
  END IF;
END
$$;

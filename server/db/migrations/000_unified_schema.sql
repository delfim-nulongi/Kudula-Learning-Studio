-- Kudula Unified Production Schema (PostgreSQL + pgvector)
-- Consolidates all core platform tables, pgvector document chunks,
-- 001_courses_schema.sql (Sprint S9), and 002_active_learning_schema.sql (Sprint S10).
-- Fully idempotent (safe to run on every server boot).

CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================================
-- 1. IDENTITY, CREDENTIALS, SESSIONS & RECOVERY
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  profile_type TEXT NOT NULL DEFAULT 'university',
  institution TEXT NOT NULL DEFAULT '',
  course_or_focus TEXT NULL,
  avatar_url TEXT NULL,
  email_avatar_url TEXT NULL,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  safety_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  onboarding JSONB NOT NULL DEFAULT '{}'::jsonb,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  onboarding_step INTEGER NOT NULL DEFAULT 1,
  onboarding_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  terms_accepted_at TIMESTAMPTZ NULL,
  terms_version TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Idempotent column upgrades for existing deployments (Clickwrap legal consent audit & onboarding persistence)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS terms_version TEXT NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS onboarding_step INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS onboarding_data JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));

CREATE TABLE IF NOT EXISTS user_credentials (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  password_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  token TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  remember_device BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires ON user_sessions (expires_at);

CREATE TABLE IF NOT EXISTS recovery_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recovery_challenges_user ON recovery_challenges (user_id);

-- ============================================================================
-- 2. WORKSPACES, DOCUMENTS & PGVECTOR CHUNKS
-- ============================================================================

CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  default_studio_tab TEXT NOT NULL DEFAULT 'documents',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspaces_owner ON workspaces (owner_id, created_at ASC);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL,
  title TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  format TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  discipline TEXT NOT NULL DEFAULT 'Geral',
  status TEXT NOT NULL DEFAULT 'ready',
  progress INTEGER NOT NULL DEFAULT 100,
  page_count INTEGER NULL,
  word_count INTEGER NOT NULL DEFAULT 0,
  char_count INTEGER NOT NULL DEFAULT 0,
  excerpt TEXT NOT NULL DEFAULT '',
  extracted_text TEXT NOT NULL DEFAULT '',
  page_texts JSONB NULL,
  reading_progress INTEGER NOT NULL DEFAULT 0,
  sha256_prefix TEXT NOT NULL DEFAULT '',
  error_message TEXT NULL,
  pipeline JSONB NOT NULL DEFAULT '[]'::jsonb,
  storage_filename TEXT NOT NULL,
  last_opened_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_owner_updated ON documents (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_owner_workspace ON documents (owner_id, workspace_id);

CREATE TABLE IF NOT EXISTS document_chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_title TEXT NOT NULL,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 1),
  page_number INTEGER NOT NULL CHECK (page_number >= 1),
  section_heading TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  start_offset INTEGER NOT NULL DEFAULT 0,
  end_offset INTEGER NOT NULL DEFAULT 0,
  embedding vector(768) NULL,
  embedding_model TEXT NULL,
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(document_title, '') || ' ' || coalesce(section_heading, '') || ' ' || coalesce(content, ''))
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_document_chunks_doc_order
  ON document_chunks (document_id, chunk_index ASC);

CREATE INDEX IF NOT EXISTS idx_document_chunks_owner_doc
  ON document_chunks (owner_id, document_id);

CREATE INDEX IF NOT EXISTS idx_document_chunks_search_gin
  ON document_chunks USING GIN (search_vector);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE indexname = 'idx_document_chunks_embedding_hnsw'
  ) THEN
    CREATE INDEX idx_document_chunks_embedding_hnsw
      ON document_chunks USING hnsw (embedding vector_cosine_ops);
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Older pgvector builds may not support HNSW; fallback cleanly without blocking startup
  NULL;
END $$;

CREATE TABLE IF NOT EXISTS async_tasks (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_async_tasks_owner ON async_tasks (owner_id, created_at DESC);

-- ============================================================================
-- 3. LEARNING STUDIO, CAREER HUB & VOICE SESSIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS studio_sessions (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, owner_id)
);

CREATE INDEX IF NOT EXISTS idx_studio_sessions_owner_updated
  ON studio_sessions (owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS career_profiles (
  owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS voice_sessions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_voice_sessions_owner_started
  ON voice_sessions (owner_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_sessions_owner_workspace
  ON voice_sessions (owner_id, workspace_id, started_at DESC);

-- ============================================================================
-- 4. KUDULA USER INTELLIGENCE (KUI)
-- ============================================================================

CREATE TABLE IF NOT EXISTS kui_declared_prefs (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kui_assessments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_kui_assessments_user
  ON kui_assessments (user_id, completed_at DESC);

CREATE TABLE IF NOT EXISTS kui_behavioral_events (
  event_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_kui_behavioral_events_user_time
  ON kui_behavioral_events (user_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS kui_inferences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_kui_inferences_user
  ON kui_inferences (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS kui_consents (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kui_audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_kui_audit_logs_user_time
  ON kui_audit_logs (user_id, timestamp DESC);

-- ============================================================================
-- 5. COURSES (001_courses_schema.sql)
-- ============================================================================

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  workspace_id TEXT NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  target_audience TEXT NOT NULL CHECK (target_audience IN ('general_education', 'university', 'professional', 'autodidact')),
  difficulty_level TEXT NOT NULL CHECK (difficulty_level IN ('beginner', 'intermediate', 'advanced')),
  learning_objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_document_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'generating', 'ready_for_review', 'approved')),
  locale TEXT NOT NULL DEFAULT 'pt-AO' CHECK (locale IN ('pt-AO', 'pt-PT', 'en-US', 'fr-FR')),
  model_used TEXT NULL,
  approved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_owner_updated
  ON courses (owner_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_courses_owner_workspace
  ON courses (owner_id, workspace_id);

CREATE TABLE IF NOT EXISTS course_modules (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  bloom_focus TEXT NULL,
  estimated_minutes INTEGER NULL CHECK (estimated_minutes IS NULL OR estimated_minutes > 0),
  order_index INTEGER NOT NULL CHECK (order_index >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (course_id, order_index)
);

CREATE INDEX IF NOT EXISTS idx_course_modules_course_order
  ON course_modules (course_id, order_index ASC);

CREATE TABLE IF NOT EXISTS course_lessons (
  id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  pedagogical_objective TEXT NOT NULL DEFAULT '',
  key_concepts JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_references JSONB NOT NULL DEFAULT '[]'::jsonb,
  practical_activity TEXT NULL,
  estimated_minutes INTEGER NULL CHECK (estimated_minutes IS NULL OR estimated_minutes > 0),
  order_index INTEGER NOT NULL CHECK (order_index >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (module_id, order_index)
);

CREATE INDEX IF NOT EXISTS idx_course_lessons_module_order
  ON course_lessons (module_id, order_index ASC);

CREATE INDEX IF NOT EXISTS idx_course_lessons_course
  ON course_lessons (course_id);

-- ============================================================================
-- 6. ACTIVE LEARNING: EXERCISES, ATTEMPTS, PROGRESS & TELEMETRY (002_active_learning_schema.sql)
-- ============================================================================

CREATE TABLE IF NOT EXISTS learning_exercises (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  workspace_id TEXT NULL,
  course_id TEXT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id TEXT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  lesson_id TEXT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  source_document_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  origin_type TEXT NOT NULL CHECK (origin_type IN ('lesson', 'module', 'course', 'document')),
  origin_title TEXT NOT NULL DEFAULT '',
  exercise_type TEXT NOT NULL CHECK (exercise_type IN ('flashcards', 'multiple_choice_quiz')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  difficulty_level TEXT NOT NULL CHECK (difficulty_level IN ('beginner', 'intermediate', 'advanced')),
  locale TEXT NOT NULL DEFAULT 'pt-AO' CHECK (locale IN ('pt-AO', 'pt-PT', 'en-US', 'fr-FR')),
  knowledge_focus TEXT NULL,
  required_for_completion BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'archived')),
  model_used TEXT NULL,
  source_gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_coverage_warning TEXT NULL,
  validation_summary JSONB NULL,
  content_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_exercises_owner_updated
  ON learning_exercises (owner_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_learning_exercises_lesson
  ON learning_exercises (owner_id, lesson_id, exercise_type);

CREATE INDEX IF NOT EXISTS idx_learning_exercises_course
  ON learning_exercises (owner_id, course_id);

CREATE TABLE IF NOT EXISTS learning_exercise_attempts (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL REFERENCES learning_exercises(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  course_id TEXT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id TEXT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  lesson_id TEXT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  exercise_type TEXT NOT NULL CHECK (exercise_type IN ('flashcards', 'multiple_choice_quiz')),
  attempt_number INTEGER NOT NULL CHECK (attempt_number >= 1),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  total_items INTEGER NOT NULL DEFAULT 0 CHECK (total_items >= 0),
  answered_items INTEGER NOT NULL DEFAULT 0 CHECK (answered_items >= 0),
  correct_items INTEGER NOT NULL DEFAULT 0 CHECK (correct_items >= 0),
  score_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (score_percent >= 0 AND score_percent <= 100),
  needs_review_item_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  quiz_answers JSONB NOT NULL DEFAULT '[]'::jsonb,
  flashcard_reviews JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exercise_id, owner_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_exercise_attempts_owner_exercise
  ON learning_exercise_attempts (owner_id, exercise_id, attempt_number DESC);

CREATE INDEX IF NOT EXISTS idx_exercise_attempts_owner_lesson
  ON learning_exercise_attempts (owner_id, lesson_id);

CREATE TABLE IF NOT EXISTS lesson_progress (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  completed_required_exercise_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_exercises_completed INTEGER NOT NULL DEFAULT 0 CHECK (required_exercises_completed >= 0),
  total_required_exercises INTEGER NOT NULL DEFAULT 0 CHECK (total_required_exercises >= 0),
  progress_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  status TEXT NOT NULL DEFAULT 'no_activities' CHECK (status IN ('no_activities', 'not_started', 'in_progress', 'completed')),
  best_quiz_score_percent NUMERIC(5,2) NULL,
  flashcard_mastery_percent NUMERIC(5,2) NULL,
  completed_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_lesson_progress_owner_course
  ON lesson_progress (owner_id, course_id);

CREATE TABLE IF NOT EXISTS learning_telemetry_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  course_id TEXT NULL REFERENCES courses(id) ON DELETE SET NULL,
  module_id TEXT NULL REFERENCES course_modules(id) ON DELETE SET NULL,
  lesson_id TEXT NULL REFERENCES course_lessons(id) ON DELETE SET NULL,
  exercise_id TEXT NULL REFERENCES learning_exercises(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (char_length(trim(event_type)) >= 2),
  result TEXT NULL,
  duration_ms INTEGER NULL CHECK (duration_ms IS NULL OR duration_ms >= 0),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- If an older narrow CHECK constraint from 002_active_learning_schema.sql exists,
-- relax it cleanly so Socratic & Voice telemetry events also persist without errors.
ALTER TABLE learning_telemetry_events
  DROP CONSTRAINT IF EXISTS learning_telemetry_events_event_type_check;

CREATE INDEX IF NOT EXISTS idx_learning_telemetry_user_time
  ON learning_telemetry_events (user_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_learning_telemetry_exercise
  ON learning_telemetry_events (exercise_id, timestamp DESC);

-- ============================================================================
-- 7. SUPABASE ROW LEVEL SECURITY (RLS) HARDENING
-- Locks down all public-schema tables against direct unauthenticated / anon
-- PostgREST API access while preserving full server-side backend access.
-- ============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.async_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kui_declared_prefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kui_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kui_behavioral_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kui_inferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kui_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kui_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_exercise_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_telemetry_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- Safe fallback on non-Supabase PostgreSQL instances without anon/authenticated roles
  NULL;
END $$;


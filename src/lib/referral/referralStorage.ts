/**
 * Client-side viral referral code capture (?ref=KUDU-XXXX) using sessionStorage.
 * Enforces strict alphanumeric/hyphen validation before storing or submitting to the API.
 */

const PENDING_REF_STORAGE_KEY = 'kudula_pending_ref';
const REF_CODE_PATTERN = /^[A-Z0-9-]{4,24}$/;

export function sanitizeClientReferralCode(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || !REF_CODE_PATTERN.test(cleaned)) return null;
  return cleaned;
}

export function captureReferralFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const rawRef = params.get('ref');
    const valid = sanitizeClientReferralCode(rawRef);
    if (valid) {
      window.sessionStorage.setItem(PENDING_REF_STORAGE_KEY, valid);
      return valid;
    }
  } catch {
    // Ignore storage quota or private browsing restrictions
  }
  return getPendingReferralCode();
}

export function getPendingReferralCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(PENDING_REF_STORAGE_KEY);
    return sanitizeClientReferralCode(stored);
  } catch {
    return null;
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_REF_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function formatMemberPassNumber(memberNumber?: number): string {
  const safe = typeof memberNumber === 'number' && Number.isFinite(memberNumber) && memberNumber > 0
    ? Math.floor(memberNumber)
    : 1;
  return `#${String(safe).padStart(4, '0')}`;
}

export function buildMemberInviteUrl(referralCode?: string | null): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : 'https://kudula.ao';
  const cleanCode = sanitizeClientReferralCode(referralCode);
  if (!cleanCode) return origin;
  return `${origin}/?ref=${encodeURIComponent(cleanCode)}`;
}

export function buildWhatsAppShareMessage(memberNumber: number | undefined, referralCode: string): string {
  const formattedNumber = formatMemberPassNumber(memberNumber);
  const inviteUrl = buildMemberInviteUrl(referralCode);
  return `Acabei de garantir o meu Passe de Membro Fundador ${formattedNumber} na Kudula Learning Studio! Estuda com o Tutor Kudu e citações directas das tuas sebentas. Entra pelo meu convite: ${inviteUrl}`;
}

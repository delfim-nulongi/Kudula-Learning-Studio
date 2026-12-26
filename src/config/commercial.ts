/**
 * Commercial contact configuration for Institutional Pilots & Upgrades.
 * Values can be overridden via Vite environment variables:
 *   - VITE_COMMERCIAL_EMAIL (default: nulongitech@gmail.com)
 *   - VITE_COMMERCIAL_WHATSAPP (digits only with country code, default: 244926965383)
 */

const DEFAULT_COMMERCIAL_EMAIL = 'nulongitech@gmail.com';
const DEFAULT_COMMERCIAL_WHATSAPP = '244926965383';

function sanitizeEmail(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_COMMERCIAL_EMAIL;
}

function sanitizeWhatsAppDigits(raw: string | undefined): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  return digits.length >= 8 ? digits : DEFAULT_COMMERCIAL_WHATSAPP;
}

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export const COMMERCIAL_EMAIL = sanitizeEmail(env.VITE_COMMERCIAL_EMAIL);
export const COMMERCIAL_WHATSAPP_DIGITS = sanitizeWhatsAppDigits(env.VITE_COMMERCIAL_WHATSAPP);

export function formatWhatsAppDisplay(digits: string = COMMERCIAL_WHATSAPP_DIGITS): string {
  if (digits.startsWith('244') && digits.length === 12) {
    return `+244 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9, 12)}`;
  }
  return `+${digits}`;
}

export function buildCommercialWhatsAppUrl(organizationName?: string): string {
  const cleanOrg = organizationName?.trim();
  const message = cleanOrg
    ? `Olá, gostaria de prolongar o piloto ou activar o plano institucional da ${cleanOrg} na Kudula.`
    : 'Olá, gostaria de falar com a equipa comercial sobre o plano institucional / piloto da Kudula Learning Studio.';
  return `https://wa.me/${COMMERCIAL_WHATSAPP_DIGITS}?text=${encodeURIComponent(message)}`;
}

export function buildCommercialMailtoUrl(organizationName?: string): string {
  const cleanOrg = organizationName?.trim();
  const subject = cleanOrg
    ? `Kudula Institucional — Piloto / Activação (${cleanOrg})`
    : 'Kudula Institucional — Contacto Comercial';
  const body = cleanOrg
    ? `Olá,\n\nGostaria de prolongar o piloto ou activar o plano institucional da ${cleanOrg} na Kudula.\n`
    : 'Olá,\n\nGostaria de saber mais sobre os planos institucionais e piloto da Kudula Learning Studio.\n';
  return `mailto:${COMMERCIAL_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

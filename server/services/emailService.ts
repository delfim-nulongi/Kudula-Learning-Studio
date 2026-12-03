/**
 * Kudula Transactional E-mail Service (Official Resend SDK)
 *
 * Uses process.env.RESEND_API_KEY and process.env.EMAIL_FROM || 'Kudula <onboarding@resend.dev>'
 * strictly on the backend to deliver:
 * 1. Password recovery OTP emails
 * 2. Welcome Founder Member Pass ("Passe de Membro Fundador Kudula") emails asynchronously on signup
 *
 * Security:
 * - Never logs RESEND_API_KEY, OTP codes, or raw email HTML bodies.
 * - Strictly HTML-escapes all interpolated user fields (name, institution, code, URLs).
 */
import { Resend } from 'resend';
import type { AppLocale } from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { pickServerLocale } from './ai/localePrompt.ts';
import { structuredLogger } from './logger.ts';

const DEFAULT_EMAIL_FROM = 'Kudula <onboarding@resend.dev>';

let cachedResendClient: Resend | null = null;
let cachedResendKey: string | null = null;

function resolveResendApiKey(): string | null {
  const raw = process.env.RESEND_API_KEY?.trim();
  if (!raw || raw === 'MY_RESEND_API_KEY') return null;
  return raw;
}

function getResendClient(): Resend | null {
  const key = resolveResendApiKey();
  if (!key) return null;
  if (!cachedResendClient || cachedResendKey !== key) {
    cachedResendClient = new Resend(key);
    cachedResendKey = key;
  }
  return cachedResendClient;
}

function resolveEmailFrom(): string {
  const raw = process.env.EMAIL_FROM?.trim();
  return raw && raw.length >= 3 ? raw : DEFAULT_EMAIL_FROM;
}

export function isResendEmailConfigured(): boolean {
  return resolveResendApiKey() !== null;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatMemberNumber(memberNumber: number): string {
  const safeNum = Number.isFinite(memberNumber) && memberNumber > 0 ? Math.floor(memberNumber) : 1;
  return `#${String(safeNum).padStart(4, '0')}`;
}

export function resolvePublicAppUrl(requestOrigin?: string): string {
  const envUrl = process.env.APP_URL?.trim();
  const candidates = [envUrl, requestOrigin?.trim(), 'https://kudula.ao'];
  for (const candidate of candidates) {
    if (!candidate || candidate === 'MY_APP_URL') continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed candidate
    }
  }
  return 'https://kudula.ao';
}

function buildRecoveryEmailContent(params: {
  recipientName: string;
  otpCode: string;
  ttlMinutes: number;
  locale?: AppLocale;
}): { subject: string; text: string; html: string } {
  const plainName = params.recipientName.trim() || 'Estudante';
  const safeName = escapeHtml(plainName);
  const safeOtp = escapeHtml(params.otpCode);
  const mins = params.ttlMinutes;

  const subject = pickServerLocale(params.locale, {
    pt: 'Kudula Learning Studio — Código de recuperação da sua conta',
    en: 'Kudula Learning Studio — Your account recovery code',
    fr: 'Kudula Learning Studio — Code de récupération de votre compte',
  });

  const heading = pickServerLocale(params.locale, {
    pt: 'Recuperação de Palavra-Passe',
    en: 'Password Recovery',
    fr: 'Récupération du mot de passe',
  });

  const plainGreeting = pickServerLocale(params.locale, {
    pt: `Olá ${plainName},`,
    en: `Hello ${plainName},`,
    fr: `Bonjour ${plainName},`,
  });

  const greeting = pickServerLocale(params.locale, {
    pt: `Olá ${safeName},`,
    en: `Hello ${safeName},`,
    fr: `Bonjour ${safeName},`,
  });

  const intro = pickServerLocale(params.locale, {
    pt: `Recebemos um pedido para redefinir a palavra-passe da sua conta Kudula. Utilize o código de verificação de 6 dígitos abaixo (válido por ${mins} minutos):`,
    en: `We received a request to reset your Kudula account password. Use the 6-digit verification code below (valid for ${mins} minutes):`,
    fr: `Nous avons reçu une demande de réinitialisation de votre mot de passe Kudula. Utilisez le code de vérification à 6 chiffres ci-dessous (valable ${mins} minutes) :`,
  });

  const ignoreNote = pickServerLocale(params.locale, {
    pt: 'Se não solicitou esta alteração, pode ignorar este e-mail com segurança. Nunca partilhe este código com terceiros.',
    en: 'If you did not request this change, you can safely ignore this email. Never share this code with anyone.',
    fr: "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail en toute sécurité. Ne partagez jamais ce code.",
  });

  const text = `${plainGreeting}\n\n${intro}\n\n${params.otpCode}\n\n${ignoreNote}\n\n— Equipa Kudula Learning Studio (Nulongi)`;

  const html = `<!doctype html>
<html lang="pt">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:32px;">
      <div style="font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#2563eb;margin-bottom:8px;">Kudula Learning Studio</div>
      <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#0f172a;">${heading}</h1>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;">${greeting}</p>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#334155;">${intro}</p>
      <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;padding:18px;text-align:center;margin-bottom:24px;">
        <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:30px;font-weight:700;letter-spacing:0.28em;color:#0f172a;">${safeOtp}</span>
      </div>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;">${ignoreNote}</p>
    </div>
  </body>
</html>`;

  return { subject, text, html };
}

export interface RecoveryEmailDispatchResult {
  mode: 'resend' | 'preview_fallback';
  messageId?: string;
}

/**
 * Sends a password recovery OTP email via the official Resend SDK when RESEND_API_KEY is configured.
 * When RESEND_API_KEY is not configured, returns `{ mode: 'preview_fallback' }` so the
 * caller keeps the local preview fallback behavior intact.
 */
export async function sendPasswordRecoveryEmail(params: {
  toEmail: string;
  maskedEmail: string;
  recipientName: string;
  otpCode: string;
  ttlSeconds: number;
  locale?: AppLocale;
  challengeId: string;
}): Promise<RecoveryEmailDispatchResult> {
  const resend = getResendClient();
  if (!resend) {
    structuredLogger.info('email.recovery.preview_fallback', {
      meta: {
        challengeId: params.challengeId,
        maskedEmail: params.maskedEmail,
        reason: 'RESEND_API_KEY_NOT_CONFIGURED',
      },
    });
    return { mode: 'preview_fallback' };
  }

  const from = resolveEmailFrom();
  const ttlMinutes = Math.max(1, Math.round(params.ttlSeconds / 60));
  const emailContent = buildRecoveryEmailContent({
    recipientName: params.recipientName,
    otpCode: params.otpCode,
    ttlMinutes,
    locale: params.locale,
  });

  const startedAt = Date.now();
  try {
    const { data, error } = await resend.emails.send({
      from,
      to: [params.toEmail],
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
    });

    const latencyMs = Date.now() - startedAt;

    if (error) {
      structuredLogger.error('email.recovery.delivery_failed', {
        status: 502,
        latencyMs,
        errorCode: 'EMAIL_DELIVERY_FAILED',
        meta: {
          provider: 'resend',
          challengeId: params.challengeId,
          maskedEmail: params.maskedEmail,
          providerError: error.name || 'RESEND_ERROR',
        },
      });

      throw new ApiProblemError({
        status: 502,
        code: 'EMAIL_DELIVERY_FAILED',
        title: pickServerLocale(params.locale, {
          pt: 'Não foi possível enviar o e-mail de recuperação',
          en: 'Could not send recovery email',
          fr: "Impossible d'envoyer l'e-mail de récupération",
        }),
        detail: pickServerLocale(params.locale, {
          pt: 'O serviço de envio de e-mail devolveu uma falha temporária. Tente novamente dentro de instantes.',
          en: 'The email delivery service encountered a temporary error. Please try again shortly.',
          fr: 'Le service de messagerie a rencontré une erreur temporaire. Veuillez réessayer dans quelques instants.',
        }),
      });
    }

    structuredLogger.info('email.recovery.sent', {
      status: 200,
      latencyMs,
      meta: {
        provider: 'resend',
        challengeId: params.challengeId,
        maskedEmail: params.maskedEmail,
        messageId: data?.id ?? null,
      },
    });

    return {
      mode: 'resend',
      messageId: data?.id,
    };
  } catch (err) {
    if (err instanceof ApiProblemError) {
      throw err;
    }

    const latencyMs = Date.now() - startedAt;
    const isTimeout = err instanceof Error && /timeout|abort/i.test(err.name + ' ' + err.message);
    structuredLogger.error(isTimeout ? 'email.recovery.timeout' : 'email.recovery.network_error', {
      latencyMs,
      errorCode: isTimeout ? 'EMAIL_DELIVERY_TIMEOUT' : 'EMAIL_DELIVERY_FAILED',
      meta: {
        provider: 'resend',
        challengeId: params.challengeId,
        maskedEmail: params.maskedEmail,
        reason: err instanceof Error ? err.message : 'unknown',
      },
    });

    throw new ApiProblemError({
      status: isTimeout ? 504 : 502,
      code: isTimeout ? 'EMAIL_DELIVERY_TIMEOUT' : 'EMAIL_DELIVERY_FAILED',
      title: pickServerLocale(params.locale, {
        pt: 'Falha ao enviar o código por e-mail',
        en: 'Failed to send verification email',
        fr: "Échec de l'envoi du code par e-mail",
      }),
      detail: pickServerLocale(params.locale, {
        pt: 'Não foi possível contactar o servidor de e-mail para entregar o código OTP. Tente novamente.',
        en: 'Could not reach the email server to deliver your OTP code. Please try again.',
        fr: 'Impossible de joindre le serveur de messagerie pour envoyer votre code OTP. Veuillez réessayer.',
      }),
    });
  }
}

function buildWelcomeMemberPassEmailContent(params: {
  recipientName: string;
  institution?: string;
  memberNumber: number;
  referralCode: string;
  inviteUrl: string;
  locale?: AppLocale;
}): { subject: string; text: string; html: string } {
  const plainName = params.recipientName.trim() || 'Estudante';
  const safeName = escapeHtml(plainName);
  const safeInstitution = escapeHtml(params.institution?.trim() || 'Kudula Learning Studio');
  const formattedNumber = formatMemberNumber(params.memberNumber);
  const safeMemberBadge = escapeHtml(`MEMBRO FUNDADOR • ${formattedNumber}`);
  const safeReferralCode = escapeHtml(params.referralCode);
  const safeInviteUrl = escapeHtml(params.inviteUrl);

  const subject = pickServerLocale(params.locale, {
    pt: `O teu Passe de Membro Fundador Kudula Learning Studio ${formattedNumber} está pronto`,
    en: `Your Kudula Learning Studio Founding Member Pass ${formattedNumber} is ready`,
    fr: `Votre Passe Membre Fondateur Kudula Learning Studio ${formattedNumber} est prêt`,
  });

  const headline = pickServerLocale(params.locale, {
    pt: 'Bem-vindo ao Círculo de Membros Fundadores',
    en: 'Welcome to the Kudula Learning Studio Founding Members Circle',
    fr: 'Bienvenue dans le Cercle des Membres Fondateurs',
  });

  const subheadline = pickServerLocale(params.locale, {
    pt: 'A tua credencial pessoal de estudo está activa e ligada ao teu espaço na Kudula Learning Studio.',
    en: 'Your personal study credential is active and linked to your Kudula Learning Studio workspace.',
    fr: 'Votre identifiant d’étude personnel est actif et lié à votre espace Kudula Learning Studio.',
  });

  const kuduNote = pickServerLocale(params.locale, {
    pt: '“Carrega as tuas sebentas, PDFs ou apontamentos e vamos transformar matéria densa em domínio real — sempre com citações directas das tuas fontes.”',
    en: '“Upload your lecture notes or PDFs and let us turn dense study material into lasting mastery — always grounded in direct citations from your sources.”',
    fr: '« Importez vos cours ou PDF et transformons vos matières complexes en maîtrise durable — toujours avec des citations directes de vos sources. »',
  });

  const kuduSignature = pickServerLocale(params.locale, {
    pt: '— Tutor Kudu · Kudula Learning Studio',
    en: '— Tutor Kudu · Kudula Learning Studio',
    fr: '— Tuteur Kudu · Kudula Learning Studio',
  });

  const inviteHeading = pickServerLocale(params.locale, {
    pt: 'Convida colegas com o teu código exclusivo',
    en: 'Invite peers with your personal code',
    fr: 'Invitez vos collègues avec votre code personnel',
  });

  const ctaLabel = pickServerLocale(params.locale, {
    pt: 'Abrir o meu Link de Convite',
    en: 'Open my Invite Link',
    fr: 'Ouvrir mon Lien d’Invitation',
  });

  const footerNote = pickServerLocale(params.locale, {
    pt: 'Dados protegidos em conformidade com a Lei n.º 22/11 (APD Angola) e RGPD. Este é um e-mail automático de boas-vindas da Kudula Learning Studio (Nulongi).',
    en: 'Protected under Angola Law No. 22/11 (APD) and GDPR. Automated welcome pass from Kudula Learning Studio (Nulongi).',
    fr: 'Données protégées conformément à la Loi n° 22/11 (APD Angola) et au RGPD. E-mail automatique de bienvenue Kudula Learning Studio (Nulongi).',
  });

  const text = [
    `KUDULA LEARNING STUDIO — ${headline}`,
    '',
    `${plainName}`,
    `MEMBRO FUNDADOR • ${formattedNumber}`,
    `Código de convite: ${params.referralCode}`,
    `Link directo de convite: ${params.inviteUrl}`,
    '',
    kuduNote,
    kuduSignature,
    '',
    footerNote,
  ].join('\n');

  const html = `<!doctype html>
<html lang="pt">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:24px 12px;background:#070d17;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f8fafc;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;background:#0b1426;border:1px solid #1e3a5f;border-radius:18px;overflow:hidden;">
            <tr>
              <td style="height:4px;background:linear-gradient(90deg,#f59e0b 0%,#06b6d4 50%,#fbbf24 100%);font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 28px 16px;">
                <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#38bdf8;">
                  KUDULA LEARNING STUDIO
                </div>
                <h1 style="margin:10px 0 6px;font-size:22px;line-height:1.25;font-weight:700;color:#ffffff;">
                  ${escapeHtml(headline)}
                </h1>
                <p style="margin:0;font-size:13px;line-height:1.55;color:#cbd5e1;">
                  ${escapeHtml(subheadline)}
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 28px 20px;">
                <!-- Premium Obsidian + Gold + Cyan Member Pass Card -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-radius:16px;padding:2px;background:linear-gradient(135deg,#f59e0b,#06b6d4,#fbbf24);">
                  <tr>
                    <td style="background:#0a1529;border-radius:14px;padding:22px;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                          <td style="vertical-align:middle;">
                            <span style="display:inline-block;padding:4px 10px;border-radius:6px;background:rgba(251,191,36,0.16);border:1px solid rgba(251,191,36,0.45);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:0.08em;color:#fcd34d;">
                              ${safeMemberBadge}
                            </span>
                          </td>
                          <td align="right" style="vertical-align:middle;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:0.1em;color:#7dd3fc;">
                            VIP FOUNDER
                          </td>
                        </tr>
                      </table>

                      <div style="margin-top:18px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:#fbbf24;">
                        Membro Titular
                      </div>
                      <div style="margin-top:4px;font-size:21px;font-weight:700;color:#ffffff;line-height:1.25;">
                        ${safeName}
                      </div>
                      <div style="margin-top:4px;font-size:12px;color:#bae6fd;">
                        ${safeInstitution}
                      </div>

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:18px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.28);border-radius:10px;">
                        <tr>
                          <td style="padding:12px 14px;">
                            <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:0.08em;text-transform:uppercase;color:#94a3b8;">
                              Código de Convite Pessoal
                            </div>
                            <div style="margin-top:3px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:17px;font-weight:700;letter-spacing:0.14em;color:#fcd34d;">
                              ${safeReferralCode}
                            </div>
                          </td>
                          <td align="right" style="padding:12px 14px;">
                            <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:0.08em;text-transform:uppercase;color:#94a3b8;">
                              Número
                            </div>
                            <div style="margin-top:3px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:17px;font-weight:700;color:#38bdf8;">
                              ${escapeHtml(formattedNumber)}
                            </div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:0 28px 20px;">
                <div style="background:#101c33;border:1px solid #1e293b;border-radius:12px;padding:16px 18px;">
                  <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#e2e8f0;font-style:italic;">
                    ${escapeHtml(kuduNote)}
                  </p>
                  <p style="margin:0;font-size:12px;font-weight:600;color:#38bdf8;">
                    ${escapeHtml(kuduSignature)}
                  </p>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:0 28px 24px;">
                <div style="font-size:12px;font-weight:600;color:#cbd5e1;margin-bottom:8px;">
                  ${escapeHtml(inviteHeading)}
                </div>
                <div style="background:#070d17;border:1px solid #1e3a5f;border-radius:10px;padding:10px 14px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#7dd3fc;word-break:break-all;">
                  ${safeInviteUrl}
                </div>
                <div style="margin-top:16px;text-align:center;">
                  <a href="${safeInviteUrl}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#0284c7;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;">
                    ${escapeHtml(ctaLabel)}
                  </a>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px 22px;border-top:1px solid #1e293b;font-size:11px;line-height:1.5;color:#64748b;">
                ${escapeHtml(footerNote)}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

/**
 * Dispatches the "Passe de Membro Fundador Kudula" welcome email asynchronously via Resend SDK.
 * Never throws so registration remains fast and non-blocking even if email delivery is unconfigured or delayed.
 */
export async function sendWelcomeMemberPassEmail(params: {
  userId: string;
  toEmail: string;
  maskedEmail: string;
  recipientName: string;
  institution?: string;
  memberNumber: number;
  referralCode: string;
  appBaseUrl?: string;
  locale?: AppLocale;
}): Promise<{ sent: boolean; mode: 'resend' | 'skipped'; messageId?: string }> {
  const resend = getResendClient();
  if (!resend) {
    structuredLogger.info('email.welcome_pass.skipped', {
      userId: params.userId,
      meta: {
        maskedEmail: params.maskedEmail,
        reason: 'RESEND_API_KEY_NOT_CONFIGURED',
      },
    });
    return { sent: false, mode: 'skipped' };
  }

  const from = resolveEmailFrom();
  const baseUrl = resolvePublicAppUrl(params.appBaseUrl);
  const inviteUrl = `${baseUrl}/?ref=${encodeURIComponent(params.referralCode)}`;

  const content = buildWelcomeMemberPassEmailContent({
    recipientName: params.recipientName,
    institution: params.institution,
    memberNumber: params.memberNumber,
    referralCode: params.referralCode,
    inviteUrl,
    locale: params.locale,
  });

  const startedAt = Date.now();
  try {
    const { data, error } = await resend.emails.send({
      from,
      to: [params.toEmail],
      subject: content.subject,
      text: content.text,
      html: content.html,
    });

    const latencyMs = Date.now() - startedAt;

    if (error) {
      structuredLogger.warn('email.welcome_pass.delivery_failed', {
        userId: params.userId,
        latencyMs,
        errorCode: 'WELCOME_EMAIL_DELIVERY_FAILED',
        meta: {
          provider: 'resend',
          maskedEmail: params.maskedEmail,
          providerError: error.name || 'RESEND_ERROR',
        },
      });
      return { sent: false, mode: 'resend' };
    }

    structuredLogger.info('email.welcome_pass.sent', {
      userId: params.userId,
      status: 200,
      latencyMs,
      meta: {
        provider: 'resend',
        maskedEmail: params.maskedEmail,
        memberNumber: params.memberNumber,
        messageId: data?.id ?? null,
      },
    });
    return { sent: true, mode: 'resend', messageId: data?.id };
  } catch (err) {
    structuredLogger.warn('email.welcome_pass.network_error', {
      userId: params.userId,
      latencyMs: Date.now() - startedAt,
      errorCode: 'WELCOME_EMAIL_NETWORK_ERROR',
      meta: {
        provider: 'resend',
        maskedEmail: params.maskedEmail,
        reason: err instanceof Error ? err.message : 'unknown',
      },
    });
    return { sent: false, mode: 'resend' };
  }
}

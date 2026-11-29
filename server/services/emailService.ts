/**
 * Kudula Transactional E-mail Service (Resend REST API)
 *
 * Uses process.env.RESEND_API_KEY and process.env.EMAIL_FROM || 'Kudula <onboarding@resend.dev>'
 * strictly on the backend to deliver real password recovery OTP emails.
 *
 * Security:
 * - Never logs RESEND_API_KEY, OTP codes, or raw email HTML bodies.
 * - Escapes all interpolated fields before building email HTML.
 * - Calls only the fixed official https://api.resend.com/emails endpoint.
 */
import type { AppLocale } from '../../src/types/contracts.ts';
import { ApiProblemError } from '../middleware/errorHandler.ts';
import { pickServerLocale } from './ai/localePrompt.ts';
import { structuredLogger } from './logger.ts';

const RESEND_API_ENDPOINT = 'https://api.resend.com/emails';
const DEFAULT_EMAIL_FROM = 'Kudula <onboarding@resend.dev>';
const RESEND_TIMEOUT_MS = 15_000;

function resolveResendApiKey(): string | null {
  const raw = process.env.RESEND_API_KEY?.trim();
  if (!raw || raw === 'MY_RESEND_API_KEY') return null;
  return raw;
}

function resolveEmailFrom(): string {
  const raw = process.env.EMAIL_FROM?.trim();
  return raw && raw.length >= 3 ? raw : DEFAULT_EMAIL_FROM;
}

export function isResendEmailConfigured(): boolean {
  return resolveResendApiKey() !== null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
    pt: 'Kudula — Código de recuperação da sua conta',
    en: 'Kudula — Your account recovery code',
    fr: 'Kudula — Code de récupération de votre compte',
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

  const text = `${plainGreeting}\n\n${intro}\n\n${params.otpCode}\n\n${ignoreNote}\n\n— Equipa Kudula (Nulongi)`;

  const html = `<!doctype html>
<html lang="pt">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:32px;">
      <div style="font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#2563eb;margin-bottom:8px;">Kudula</div>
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
 * Sends a password recovery OTP email via Resend when RESEND_API_KEY is configured.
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
  const apiKey = resolveResendApiKey();
  if (!apiKey) {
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
    const response = await fetch(RESEND_API_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.toEmail],
        subject: emailContent.subject,
        text: emailContent.text,
        html: emailContent.html,
      }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });

    const latencyMs = Date.now() - startedAt;

    if (!response.ok) {
      let providerErrName = `HTTP_${response.status}`;
      try {
        const errJson = (await response.json()) as { name?: string; message?: string };
        providerErrName = errJson.name || providerErrName;
      } catch {
        // Ignore non-JSON error body
      }

      structuredLogger.error('email.recovery.delivery_failed', {
        status: response.status,
        latencyMs,
        errorCode: 'EMAIL_DELIVERY_FAILED',
        meta: {
          provider: 'resend',
          challengeId: params.challengeId,
          maskedEmail: params.maskedEmail,
          providerError: providerErrName,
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

    const resJson = (await response.json().catch(() => ({}))) as { id?: string };
    structuredLogger.info('email.recovery.sent', {
      status: response.status,
      latencyMs,
      meta: {
        provider: 'resend',
        challengeId: params.challengeId,
        maskedEmail: params.maskedEmail,
        messageId: resJson.id ?? null,
      },
    });

    return {
      mode: 'resend',
      messageId: resJson.id,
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

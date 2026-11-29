import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Edit3,
  KeyRound,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  TimerOff,
} from 'lucide-react';
import { StatusBadge } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  RecoveryChannel,
  RecoveryRequestResponse,
  RecoveryVerifyResponse,
} from '@/src/types/contracts';
import { AuthSplitShell } from '../components/AuthSplitShell';
import { RecoveryStepper } from '../components/RecoveryStepper';

interface OtpVerificationScreenProps {
  challenge: RecoveryRequestResponse;
  onBackToLogin: () => void;
  onEditContact: () => void;
  onChallengeUpdated: (next: RecoveryRequestResponse) => void;
  onVerified: (result: RecoveryVerifyResponse) => void;
}

interface OtpFailureState {
  code: string;
  title: string;
  detail: string;
  reason: 'invalid' | 'expired' | 'locked';
  attemptsUsed: number;
  maxAttempts: number;
  rejectedCode: string;
}

/**
 * SCR-05 (OTP Verification) & SCR-152 (Invalid / Expired OTP State)
 */
export function OtpVerificationScreen({
  challenge,
  onBackToLogin,
  onEditContact,
  onChallengeUpdated,
  onVerified,
}: OtpVerificationScreenProps) {
  const { locale, pushToast } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(0, Math.floor((Date.parse(challenge.expiresAt) - Date.now()) / 1000)),
  );
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [failure, setFailure] = useState<OtpFailureState | null>(null);
  const [shakeTick, setShakeTick] = useState(0);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    const computeRemaining = () =>
      Math.max(0, Math.floor((Date.parse(challenge.expiresAt) - Date.now()) / 1000));
    setSecondsLeft(computeRemaining());

    const timer = window.setInterval(() => {
      const next = computeRemaining();
      setSecondsLeft(next);
      if (next <= 0) {
        window.clearInterval(timer);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [challenge.expiresAt]);

  const isExpired = secondsLeft <= 0 || failure?.reason === 'expired';
  const isLocked = failure?.reason === 'locked';
  const isErrorView = Boolean(failure) || isExpired;

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60)
      .toString()
      .padStart(2, '0');
    const rem = (secs % 60).toString().padStart(2, '0');
    return `${mins}:${rem}`;
  };

  const progressPercent = isExpired
    ? 100
    : Math.max(0, Math.min(100, (secondsLeft / challenge.ttlSeconds) * 100));

  const fullCode = digits.join('');

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      setDigits((prev) => {
        const next = [...prev];
        chars.forEach((ch, offset) => {
          if (index + offset < 6) next[index + offset] = ch;
        });
        return next;
      });
      const focusIdx = Math.min(5, index + chars.length);
      inputRefs.current[focusIdx]?.focus();
      setFailure(null);
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (failure?.reason === 'invalid') {
      setFailure(null);
    }
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((char, idx) => {
      next[idx] = char;
    });
    setDigits(next);
    setFailure(null);
    const focusIdx = Math.min(5, pasted.length);
    inputRefs.current[focusIdx]?.focus();
  };

  const submitVerification = async (overrideCode?: string, simulateExpired = false) => {
    const codeToCheck = overrideCode ?? fullCode;
    if (!simulateExpired && codeToCheck.length < 6) {
      pushToast({
        tone: 'warning',
        title: L({ pt: 'Código incompleto', en: 'Incomplete code', fr: 'Code incomplet' }),
        description: L({
          pt: 'Introduza os 6 dígitos do código de verificação.',
          en: 'Enter all 6 digits of the verification code.',
          fr: 'Saisissez les 6 chiffres du code de vérification.',
        }),
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await kudulaApi.verifyRecoveryOtp({
        challengeId: challenge.challengeId,
        code: simulateExpired ? codeToCheck.padEnd(6, '0').slice(0, 6) : codeToCheck,
        simulateExpired,
      });
      setFailure(null);
      pushToast({
        tone: 'success',
        title: L({ pt: 'Código OTP validado', en: 'OTP code validated', fr: 'Code OTP validé' }),
        description: L({
          pt: 'Pode agora definir a sua nova palavra-passe.',
          en: 'You can now set your new password.',
          fr: 'Vous pouvez maintenant définir votre nouveau mot de passe.',
        }),
      });
      onVerified(res.data);
    } catch (err) {
      if (err instanceof KudulaApiError) {
        const meta = err.problem.meta ?? {};
        const reason =
          meta.reason === 'expired' || err.problem.code === 'OTP_EXPIRED'
            ? 'expired'
            : meta.reason === 'locked' || err.problem.code === 'OTP_MAX_ATTEMPTS'
              ? 'locked'
              : 'invalid';
        setFailure({
          code: err.problem.code,
          title: err.problem.title,
          detail: err.problem.detail,
          reason,
          attemptsUsed: Number(meta.attemptsUsed ?? 1),
          maxAttempts: Number(meta.maxAttempts ?? challenge.maxAttempts),
          rejectedCode: codeToCheck || '000000',
        });
        if (reason === 'expired') {
          setSecondsLeft(0);
        }
        setShakeTick((t) => t + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (channel?: RecoveryChannel) => {
    setResending(true);
    try {
      const res = await kudulaApi.resendRecoveryOtp({
        challengeId: challenge.challengeId,
        channel,
      });
      onChallengeUpdated(res.data);
      setDigits(['', '', '', '', '', '']);
      setFailure(null);
      setSecondsLeft(res.data.ttlSeconds);
      inputRefs.current[0]?.focus();
      const chName = (channel ?? res.data.channel).toUpperCase();
      pushToast({
        tone: 'success',
        title: L({ pt: 'Novo código OTP emitido', en: 'New OTP code issued', fr: 'Nouveau code OTP envoyé' }),
        description: L({
          pt: `Novo código de 6 dígitos enviado via ${chName} com validade de 5 minutos.`,
          en: `New 6-digit code sent via ${chName}, valid for 5 minutes.`,
          fr: `Nouveau code à 6 chiffres envoyé via ${chName}, valable 5 minutes.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Falha ao reenviar OTP', en: 'Failed to resend OTP', fr: "Échec d'envoi du code OTP" }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setResending(false);
    }
  };

  const handleAutofillPreview = () => {
    if (!challenge.deliveryPreviewCode) return;
    const chars = challenge.deliveryPreviewCode.slice(0, 6).split('');
    setDigits(chars);
    setFailure(null);
    inputRefs.current[5]?.focus();
  };

  return (
    <AuthSplitShell
      ratio="asymmetric"
      screenCode={
        isErrorView
          ? L({
              pt: 'SCR-152 · OTP Inválido / Expirado',
              en: 'SCR-152 · Invalid / Expired OTP',
              fr: 'SCR-152 · OTP Invalide / Expiré',
            })
          : L({
              pt: 'SCR-05 · Verificação OTP',
              en: 'SCR-05 · OTP Verification',
              fr: 'SCR-05 · Vérification OTP',
            })
      }
      leftHeaderBadge={
        isErrorView
          ? L({ pt: 'Alerta de Validação', en: 'Validation Alert', fr: 'Alerte de Validation' })
          : L({ pt: 'Verificação em Curso', en: 'Verification Active', fr: 'Vérification en Cours' })
      }
      leftContent={
        <div className="space-y-6">
          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
              {L({
                pt: 'Recuperação segura e controlada do teu acesso.',
                en: 'Secure and controlled recovery of your access.',
                fr: 'Récupération sécurisée et contrôlée de votre accès.',
              })}
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">
              {isErrorView
                ? L({
                    pt: 'O código anterior foi rejeitado ou expirou pelo limite de tempo. Reenvia um novo código de uso único para prosseguir com segurança.',
                    en: 'The previous code was rejected or expired. Request a new one-time code to continue securely.',
                    fr: 'Le code précédent a été rejeté ou a expiré. Demandez un nouveau code à usage unique pour continuer en toute sécurité.',
                  })
                : L({
                    pt: 'Confirma a posse da tua conta com o código de 6 dígitos enviado. Os códigos expirados ou já utilizados são invalidados automaticamente.',
                    en: 'Confirm account ownership using the 6-digit code sent to you. Expired or used codes are invalidated automatically.',
                    fr: 'Confirmez la propriété de votre compte avec le code à 6 chiffres envoyé. Les codes expirés ou utilisés sont automatiquement invalidés.',
                  })}
            </p>
          </div>

          <RecoveryStepper
            currentStep={2}
            step2State={isErrorView ? 'error' : 'active'}
            maskedEmail={challenge.maskedEmail}
            maskedPhone={challenge.maskedPhone}
            otpErrorText={
              failure
                ? `${L({
                    pt: `Tentativa ${failure.attemptsUsed} de ${failure.maxAttempts}`,
                    en: `Attempt ${failure.attemptsUsed} of ${failure.maxAttempts}`,
                    fr: `Tentative ${failure.attemptsUsed} sur ${failure.maxAttempts}`,
                  })} · ${
                    failure.reason === 'expired'
                      ? L({ pt: 'Validade expirada', en: 'Expired', fr: 'Validité expirée' })
                      : failure.reason === 'locked'
                        ? L({ pt: 'Código bloqueado', en: 'Code locked', fr: 'Code bloqué' })
                        : L({ pt: 'Código não corresponde', en: 'Code mismatch', fr: 'Code incorrect' })
                  }`
                : isExpired
                  ? L({
                      pt: 'A validade de 5 minutos expirou.',
                      en: 'The 5-minute window expired.',
                      fr: 'La fenêtre de 5 minutes a expiré.',
                    })
                  : undefined
            }
          />

          <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-xs text-[#CBD5E1]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
            <p className="leading-relaxed">
              <strong className="text-white">
                {L({
                  pt: 'Proteção anti-replay e limite de tentativas:',
                  en: 'Anti-replay & attempt limit:',
                  fr: 'Protection anti-rejeu et limite de tentatives :',
                })}
              </strong>{' '}
              {L({
                pt: `após ${challenge.maxAttempts} tentativas falhadas ou 5 minutos sem confirmação, o código é revogado e é necessário emitir um novo.`,
                en: `after ${challenge.maxAttempts} failed attempts or 5 minutes without confirmation, the code is revoked and a new one must be issued.`,
                fr: `après ${challenge.maxAttempts} tentatives échouées ou 5 minutes sans confirmation, le code est révoqué et un nouveau doit être émis.`,
              })}
            </p>
          </div>
        </div>
      }
      rightTopLeft={
        <button
          type="button"
          onClick={onBackToLogin}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>
            {L({
              pt: 'Voltar ao Início de Sessão',
              en: 'Back to Sign In',
              fr: 'Retour à la Connexion',
            })}
          </span>
        </button>
      }
      rightTopBadge={
        <StatusBadge
          status={isErrorView ? 'failed' : 'processing'}
          label={
            isErrorView
              ? L({ pt: 'Alerta de Validação', en: 'Validation Alert', fr: 'Alerte de Validation' })
              : L({ pt: 'A aguardar código', en: 'Awaiting code', fr: 'En attente du code' })
          }
        />
      }
      rightContent={
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="space-y-2">
            {isErrorView && (
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-status-error)]">
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>
                  {L({
                    pt: 'Falha de Verificação Temporária',
                    en: 'Temporary Verification Failure',
                    fr: 'Échec Temporaire de Vérification',
                  })}
                </span>
              </div>
            )}
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {isErrorView
                ? L({
                    pt: 'Código incorreto ou expirado',
                    en: 'Incorrect or expired code',
                    fr: 'Code incorrect ou expiré',
                  })
                : L({
                    pt: 'Insere o código de 6 dígitos',
                    en: 'Enter the 6-digit code',
                    fr: 'Saisissez le code à 6 chiffres',
                  })}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {isErrorView ? (
                L({
                  pt: 'O código inserido não corresponde ao token emitido ou a janela de validade de 5 minutos expirou.',
                  en: 'The entered code does not match the issued token or the 5-minute validity window has expired.',
                  fr: 'Le code saisi ne correspond pas au jeton émis ou le délai de 5 minutes a expiré.',
                })
              ) : (
                <>
                  {L({
                    pt: 'Enviámos um código de verificação para ',
                    en: 'We sent a verification code to ',
                    fr: 'Nous avons envoyé un code de vérification à ',
                  })}
                  <strong className="font-mono text-xs text-[var(--color-text-primary)]">
                    {challenge.maskedEmail}
                  </strong>
                  {challenge.maskedPhone && (
                    <>
                      {L({ pt: ' e ', en: ' and ', fr: ' et ' })}
                      <strong className="font-mono text-xs text-[var(--color-text-primary)]">
                        {challenge.maskedPhone}
                      </strong>
                    </>
                  )}
                  .
                </>
              )}
            </p>
          </div>

          {isErrorView && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--color-status-error)]/35 bg-[var(--color-status-error)]/10 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-status-error)]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {failure
                    ? failure.title
                    : L({
                        pt: 'Código OTP expirado (Validade esgotada)',
                        en: 'OTP code expired (Time limit reached)',
                        fr: 'Code OTP expiré (Validité écoulée)',
                      })}
                </span>
              </div>
              <p className="pl-6 text-xs leading-relaxed text-[var(--color-text-primary)]/90">
                {failure ? (
                  <>
                    {L({ pt: 'O código ', en: 'The code ', fr: 'Le code ' })}
                    <code className="rounded bg-[var(--color-bg-surface)] px-1.5 py-0.5 font-mono font-bold text-[var(--color-status-error)]">
                      {failure.rejectedCode}
                    </code>
                    {L({ pt: ' foi rejeitado. ', en: ' was rejected. ', fr: ' a été rejeté. ' })}
                    {failure.detail}
                  </>
                ) : (
                  L({
                    pt: 'O tempo limite de 5 minutos terminou. Solicita um novo código OTP para concluir a recuperação.',
                    en: 'The 5-minute limit ended. Request a new OTP code to complete recovery.',
                    fr: 'Le délai de 5 minutes est écoulé. Demandez un nouveau code OTP pour terminer la récupération.',
                  })
                )}
              </p>
            </div>
          )}

          {!isExpired && !isLocked && challenge.deliveryPreviewCode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-accent-cyan)]/30 bg-[var(--color-accent-cyan)]/8 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <KeyRound className="h-3.5 w-3.5 text-[var(--color-accent-cyan)] shrink-0" />
                <span className="text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Ambiente local · OTP: ',
                    en: 'Local preview · OTP: ',
                    fr: 'Aperçu local · OTP : ',
                  })}
                  <strong className="font-mono tracking-widest text-[var(--color-text-primary)]">
                    {challenge.deliveryPreviewCode}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={handleAutofillPreview}
                className="font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
              >
                {L({ pt: 'Preencher código', en: 'Autofill code', fr: 'Remplir le code' })}
              </button>
            </div>
          )}

          {!isExpired && !isLocked && !challenge.deliveryPreviewCode && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 px-3.5 py-2.5 text-xs text-[var(--color-text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-status-success)] shrink-0" />
              <span>
                {L({
                  pt: `Enviámos o código de 6 dígitos para ${challenge.maskedEmail}. Verifique a caixa de entrada e a pasta de spam.`,
                  en: `We sent a 6-digit code to ${challenge.maskedEmail}. Check your inbox and spam folder.`,
                  fr: `Nous avons envoyé un code à 6 chiffres à ${challenge.maskedEmail}. Vérifiez votre boîte de réception et vos spams.`,
                })}
              </span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitVerification();
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                  {L({ pt: 'Código de 6 dígitos', en: '6-digit code', fr: 'Code à 6 chiffres' })}
                </span>
                {isErrorView && (
                  <span className="font-mono text-[11px] font-semibold text-[var(--color-status-error)]">
                    {isExpired
                      ? L({ pt: 'EXPIRADO', en: 'EXPIRED', fr: 'EXPIRÉ' })
                      : isLocked
                        ? L({ pt: 'BLOQUEADO (3/3)', en: 'LOCKED (3/3)', fr: 'BLOQUÉ (3/3)' })
                        : L({
                            pt: `TENTATIVA ${failure?.attemptsUsed ?? 1} DE ${challenge.maxAttempts}`,
                            en: `ATTEMPT ${failure?.attemptsUsed ?? 1} OF ${challenge.maxAttempts}`,
                            fr: `TENTATIVE ${failure?.attemptsUsed ?? 1} SUR ${challenge.maxAttempts}`,
                          })}
                  </span>
                )}
              </div>

              <div
                key={shakeTick}
                className="grid grid-cols-6 gap-2 sm:gap-2.5"
                role="group"
                aria-label={L({
                  pt: 'Matriz de 6 dígitos OTP',
                  en: '6-digit OTP matrix',
                  fr: 'Grille de 6 chiffres OTP',
                })}
              >
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    disabled={isExpired || isLocked || submitting}
                    aria-label={L({
                      pt: `Dígito ${idx + 1} de 6`,
                      en: `Digit ${idx + 1} of 6`,
                      fr: `Chiffre ${idx + 1} sur 6`,
                    })}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    onPaste={handlePaste}
                    placeholder="·"
                    className={`h-14 sm:h-15 w-full rounded-xl border text-center font-mono text-xl font-bold transition-all focus:outline-none tabular-nums disabled:opacity-70 ${
                      isErrorView
                        ? 'border-[var(--color-status-error)]/60 bg-[var(--color-status-error)]/10 text-[var(--color-status-error)] focus:border-[var(--color-status-error)]'
                        : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:ring-2 focus:ring-[var(--color-action-primary)]/25'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                {isExpired ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--color-status-error)]">
                    <TimerOff className="h-3.5 w-3.5" />
                    <span>
                      {L({
                        pt: 'Código expirado (00:00)',
                        en: 'Code expired (00:00)',
                        fr: 'Code expiré (00:00)',
                      })}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
                    <Clock className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
                    <span>
                      {L({ pt: 'O código expira em ', en: 'Code expires in ', fr: 'Le code expire dans ' })}
                      <strong className="font-mono text-[var(--color-text-primary)] tabular-nums">
                        {formatTime(secondsLeft)}
                      </strong>
                    </span>
                  </span>
                )}
                <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {isExpired
                    ? L({ pt: 'TTL esgotado', en: 'TTL elapsed', fr: 'TTL expiré' })
                    : L({ pt: 'Validade 5 min', en: 'Valid 5 min', fr: 'Valable 5 min' })}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isExpired
                      ? 'bg-[var(--color-status-error)]'
                      : 'bg-[var(--color-action-primary)]'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {isExpired || isLocked ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={resending}
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => handleResend()}
                className="w-full"
              >
                {L({
                  pt: 'Reenviar Novo Código OTP (SMS ou E-mail)',
                  en: 'Resend New OTP Code (SMS or Email)',
                  fr: 'Renvoyer un Nouveau Code OTP (SMS ou E-mail)',
                })}
              </Button>
            ) : (
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={submitting}
                rightIcon={<ArrowRight className="h-4 w-4" />}
                className="w-full"
              >
                {L({
                  pt: 'Validar Código OTP & Continuar',
                  en: 'Verify OTP Code & Continue',
                  fr: 'Valider le Code OTP & Continuer',
                })}
              </Button>
            )}
          </form>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={resending}
              leftIcon={<MessageSquare className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />}
              onClick={() => handleResend('whatsapp')}
            >
              {L({
                pt: 'Reenviar via WhatsApp',
                en: 'Resend via WhatsApp',
                fr: 'Renvoyer via WhatsApp',
              })}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
              onClick={onEditContact}
            >
              {L({ pt: 'Editar Contacto', en: 'Edit Contact', fr: 'Modifier le Contact' })}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-default)] pt-3 text-xs text-[var(--color-text-secondary)]">
            <button
              type="button"
              disabled={resending}
              onClick={() => handleResend('sms')}
              className="inline-flex items-center gap-1 font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>{L({ pt: 'Reenviar por SMS', en: 'Resend by SMS', fr: 'Renvoyer par SMS' })}</span>
            </button>

            {!isExpired && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitVerification(fullCode || '842910', true)}
                className="text-[11px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-status-error)] hover:underline cursor-pointer"
              >
                {L({
                  pt: 'Testar estado expirado (SCR-152)',
                  en: 'Test expired state (SCR-152)',
                  fr: 'Tester état expiré (SCR-152)',
                })}
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}

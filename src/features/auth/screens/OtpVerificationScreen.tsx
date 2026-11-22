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
 * SCR-05 (Verificação OTP) & SCR-152 (Estado de Código OTP Incorrecto ou Expirado)
 * Suporta matriz interactiva de 6 dígitos com auto-avanço, colagem completa,
 * temporizador regressivo de 5 minutos e recuperação imediata no estado SCR-152.
 */
export function OtpVerificationScreen({
  challenge,
  onBackToLogin,
  onEditContact,
  onChallengeUpdated,
  onVerified,
}: OtpVerificationScreenProps) {
  const { pushToast } = useApp();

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

    // Handle multi-character input or mobile autofill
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
        title: 'Código incompleto',
        description: 'Introduza os 6 dígitos do código de verificação.',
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
        title: 'Código OTP validado',
        description: 'Pode agora definir a sua nova palavra-passe.',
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
      pushToast({
        tone: 'success',
        title: 'Novo código OTP emitido',
        description: `Novo código de 6 dígitos enviado via ${
          (channel ?? res.data.channel).toUpperCase()
        } com validade de 5 minutos.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao reenviar OTP',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setResending(false);
    }
  };

  const handleAutofillPreview = () => {
    const chars = challenge.deliveryPreviewCode.slice(0, 6).split('');
    setDigits(chars);
    setFailure(null);
    inputRefs.current[5]?.focus();
  };

  return (
    <AuthSplitShell
      ratio="asymmetric"
      screenCode={isErrorView ? 'SCR-152 · OTP Inválido / Expirado' : 'SCR-05 · Verificação OTP'}
      leftHeaderBadge={isErrorView ? 'Alerta de Validação' : 'Verificação em Curso'}
      leftContent={
        <div className="space-y-6">
          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
              Recuperação segura e controlada do teu acesso.
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">
              {isErrorView
                ? 'O código anterior foi rejeitado ou expirou pelo limite de tempo. Reenvia um novo código de uso único para prosseguir com segurança.'
                : 'Confirma a posse da tua conta com o código de 6 dígitos enviado. Os códigos expirados ou já utilizados são invalidados automaticamente.'}
            </p>
          </div>

          <RecoveryStepper
            currentStep={2}
            step2State={isErrorView ? 'error' : 'active'}
            maskedEmail={challenge.maskedEmail}
            maskedPhone={challenge.maskedPhone}
            otpErrorText={
              failure
                ? `Tentativa ${failure.attemptsUsed} de ${failure.maxAttempts} · ${
                    failure.reason === 'expired'
                      ? 'Validade expirada'
                      : failure.reason === 'locked'
                        ? 'Código bloqueado'
                        : 'Código não corresponde'
                  }`
                : isExpired
                  ? 'A validade de 5 minutos expirou.'
                  : undefined
            }
          />

          <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-xs text-[#CBD5E1]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
            <p className="leading-relaxed">
              <strong className="text-white">Proteção anti-replay e limite de tentativas:</strong>{' '}
              após {challenge.maxAttempts} tentativas falhadas ou 5 minutos sem confirmação, o
              código é revogado e é necessário emitir um novo.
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
          <span>Voltar ao Início de Sessão</span>
        </button>
      }
      rightTopBadge={
        <StatusBadge
          status={isErrorView ? 'failed' : 'processing'}
          label={isErrorView ? 'Alerta de Validação' : 'A aguardar código'}
        />
      }
      rightContent={
        <div className="mx-auto w-full max-w-md space-y-6">
          {/* Heading switches cleanly between SCR-05 and SCR-152 */}
          <div className="space-y-2">
            {isErrorView && (
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-status-error)]">
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Falha de Verificação Temporária</span>
              </div>
            )}
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {isErrorView ? 'Código incorreto ou expirado' : 'Insere o código de 6 dígitos'}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
              {isErrorView ? (
                'O código inserido não corresponde ao token emitido ou a janela de validade de 5 minutos expirou.'
              ) : (
                <>
                  Enviámos um código de verificação para{' '}
                  <strong className="font-mono text-xs text-[var(--color-text-primary)]">
                    {challenge.maskedEmail}
                  </strong>
                  {challenge.maskedPhone && (
                    <>
                      {' '}
                      e{' '}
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

          {/* SCR-152 Prominent Error Alert Banner */}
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
                    : `Código OTP expirado (Validade esgotada)`}
                </span>
              </div>
              <p className="pl-6 text-xs leading-relaxed text-[var(--color-text-primary)]/90">
                {failure ? (
                  <>
                    O código{' '}
                    <code className="rounded bg-[var(--color-bg-surface)] px-1.5 py-0.5 font-mono font-bold text-[var(--color-status-error)]">
                      {failure.rejectedCode}
                    </code>{' '}
                    foi rejeitado. {failure.detail}
                  </>
                ) : (
                  'O tempo limite de 5 minutos terminou. Solicita um novo código OTP para concluir a recuperação.'
                )}
              </p>
            </div>
          )}

          {/* Local Preview Helper (allows seamless end-to-end QA in sandbox without external SMS/SMTP) */}
          {!isExpired && !isLocked && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-accent-cyan)]/30 bg-[var(--color-accent-cyan)]/8 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <KeyRound className="h-3.5 w-3.5 text-[var(--color-accent-cyan)] shrink-0" />
                <span className="text-[var(--color-text-secondary)]">
                  Ambiente local · OTP:{' '}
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
                Preencher código
              </button>
            </div>
          )}

          {/* 6-Digit Interactive OTP Matrix */}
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
                  Código de 6 dígitos
                </span>
                {isErrorView && (
                  <span className="font-mono text-[11px] font-semibold text-[var(--color-status-error)]">
                    {isExpired
                      ? 'EXPIRADO'
                      : isLocked
                        ? 'BLOQUEADO (3/3)'
                        : `TENTATIVA ${failure?.attemptsUsed ?? 1} DE ${challenge.maxAttempts}`}
                  </span>
                )}
              </div>

              <div
                key={shakeTick}
                className="grid grid-cols-6 gap-2 sm:gap-2.5"
                role="group"
                aria-label="Matriz de 6 dígitos OTP"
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
                    aria-label={`Dígito ${idx + 1} de 6`}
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

            {/* Countdown Timer & Progress Bar */}
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                {isExpired ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--color-status-error)]">
                    <TimerOff className="h-3.5 w-3.5" />
                    <span>Código expirado (00:00)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
                    <Clock className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
                    <span>
                      O código expira em{' '}
                      <strong className="font-mono text-[var(--color-text-primary)] tabular-nums">
                        {formatTime(secondsLeft)}
                      </strong>
                    </span>
                  </span>
                )}
                <span className="font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                  {isExpired ? 'TTL esgotado' : 'Validade 5 min'}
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

            {/* Primary CTA: Validate (SCR-05) OR Resend immediately (SCR-152 expired/locked) */}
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
                Reenviar Novo Código OTP (SMS ou E-mail)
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
                Validar Código OTP & Continuar
              </Button>
            )}
          </form>

          {/* Secondary Recovery Actions (Matching SCR-05 & SCR-152) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={resending}
              leftIcon={<MessageSquare className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />}
              onClick={() => handleResend('whatsapp')}
            >
              Reenviar via WhatsApp
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
              onClick={onEditContact}
            >
              Editar Contacto
            </Button>
          </div>

          {/* Quick Channel & QA State Links */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-default)] pt-3 text-xs text-[var(--color-text-secondary)]">
            <button
              type="button"
              disabled={resending}
              onClick={() => handleResend('sms')}
              className="inline-flex items-center gap-1 font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Reenviar por SMS</span>
            </button>

            {!isExpired && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitVerification(fullCode || '842910', true)}
                className="text-[11px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-status-error)] hover:underline cursor-pointer"
              >
                Testar estado expirado (SCR-152)
              </button>
            )}
          </div>
        </div>
      }
    />
  );
}

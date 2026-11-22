import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { StatusBadge } from '@/src/components/ui/Badge';
import { Button } from '@/src/components/ui/Button';
import { ErrorState } from '@/src/components/ui/States';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type { ProblemDetails, RecoveryVerifyResponse } from '@/src/types/contracts';
import { AuthSplitShell } from '../components/AuthSplitShell';
import {
  evaluatePasswordPolicy,
  PasswordStrengthMeter,
} from '../components/PasswordStrengthMeter';
import { RecoveryStepper } from '../components/RecoveryStepper';

interface ResetPasswordScreenProps {
  verified: RecoveryVerifyResponse;
  onBackToLogin: () => void;
}

/**
 * SCR-06 — Redefinição de Nova Palavra-Passe
 * Exige política forte (10+ caracteres, maiúsculas/minúsculas, número + símbolo, sem repetir últimas 3)
 * e permite terminar sessões activas noutros dispositivos.
 */
export function ResetPasswordScreen({
  verified,
  onBackToLogin,
}: ResetPasswordScreenProps) {
  const { adoptAuthSession, pushToast } = useApp();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  const policy = evaluatePasswordPolicy(newPassword, 'reset');
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);
    setClientError(null);

    if (!policy.isValid) {
      setClientError(
        'A nova palavra-passe deve ter pelo menos 10 caracteres, letras maiúsculas e minúsculas, um número e um símbolo especial.',
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setClientError('A confirmação da palavra-passe não coincide.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await kudulaApi.resetPasswordWithToken({
        challengeId: verified.challengeId,
        resetToken: verified.resetToken,
        newPassword,
        revokeOtherSessions,
      });
      await adoptAuthSession(res.data);
      pushToast({
        tone: 'success',
        title: 'Palavra-passe actualizada com sucesso',
        description: revokeOtherSessions
          ? 'As sessões anteriores foram terminadas e o seu workspace foi restaurado.'
          : 'A sua nova palavra-passe está activa.',
      });
    } catch (err) {
      if (err instanceof KudulaApiError) {
        setProblem(err.problem);
      } else {
        setClientError('Não foi possível actualizar a palavra-passe. Tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      ratio="asymmetric"
      screenCode="SCR-06 · Redefinição de Nova Palavra-Passe"
      leftHeaderBadge="Sessão OTP Validada"
      leftContent={
        <div className="space-y-6">
          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
              Cria a tua nova palavra-passe segura.
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">
              O teu código OTP foi validado com êxito. Define agora uma nova palavra-passe forte e
              inédita para voltar a aceder ao teu workspace Kudula.
            </p>
          </div>

          <RecoveryStepper
            currentStep={3}
            step2State="verified"
            maskedEmail={verified.maskedEmail}
            maskedPhone={verified.maskedPhone}
          />

          <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-xs text-[#CBD5E1]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
            <p className="leading-relaxed">
              <strong className="text-white">Armazenamento derivado seguro:</strong> a nova
              palavra-passe é protegida com sal único e derivação criptográfica no servidor antes de
              qualquer persistência.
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
      rightTopBadge={<StatusBadge status="verified" label="Sessão OTP validada" />}
      rightContent={
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="space-y-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-status-success)]">
              Passo 3 de 3 · Nova Credencial
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              Define a tua nova palavra-passe
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Escolhe uma palavra-passe robusta para a conta{' '}
              <strong className="font-mono text-xs text-[var(--color-text-primary)]">
                {verified.maskedEmail}
              </strong>
              . Não reutilizes palavras-passe recentes.
            </p>
          </div>

          {problem && <ErrorState problem={problem} />}
          {clientError && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3.5 py-2.5 text-xs font-medium text-[var(--color-status-error)]"
            >
              {clientError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* New Password */}
            <div className="space-y-1.5">
              <label
                htmlFor="reset-new-password"
                className="block text-xs font-medium text-[var(--color-text-primary)]"
              >
                Nova Palavra-passe
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="reset-new-password"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 10 caracteres (ex.: Kudula#2026!)"
                  className="h-11 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-10 pr-11 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showNew ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* 4-Segment Strength Meter & Security Checklist */}
            <PasswordStrengthMeter password={newPassword} mode="reset" />

            {/* Confirm New Password */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  Confirmar Nova Palavra-passe
                </label>
                {passwordsMatch && (
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--color-status-success)]/12 px-2 py-0.5 text-[11px] font-medium text-[var(--color-status-success)]">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Palavras-passe coincidem</span>
                  </span>
                )}
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="reset-confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Reintroduz a nova palavra-passe"
                  className={`h-11 w-full rounded-lg border bg-[var(--color-bg-surface)] pl-10 pr-11 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none ${
                    passwordsMismatch
                      ? 'border-[var(--color-status-error)]'
                      : 'border-[var(--color-border-strong)] focus:border-[var(--color-action-primary)]'
                  }`}
                />
                <button
                  type="button"
                  aria-label={showConfirm ? 'Ocultar confirmação' : 'Mostrar confirmação'}
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Session Revocation Checkbox */}
            <label className="flex items-start gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 p-3.5 text-xs text-[var(--color-text-primary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={revokeOtherSessions}
                onChange={(e) => setRevokeOtherSessions(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[var(--color-border-strong)] accent-[var(--color-action-primary)] shrink-0"
              />
              <span className="leading-relaxed">
                Terminar sessões activas em todos os outros dispositivos e revogar tokens de sessão
                anteriores imediatamente.
              </span>
            </label>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              rightIcon={<ArrowRight className="h-4 w-4" />}
              className="w-full"
            >
              Atualizar Palavra-Passe & Aceder ao Workspace
            </Button>
          </form>
        </div>
      }
    />
  );
}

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
import { pickLocale } from '@/src/lib/i18n';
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
 * SCR-06 — Set New Password
 */
export function ResetPasswordScreen({
  verified,
  onBackToLogin,
}: ResetPasswordScreenProps) {
  const { locale, adoptAuthSession, pushToast } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  const policy = evaluatePasswordPolicy(newPassword, 'reset', locale);
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);
    setClientError(null);

    if (!policy.isValid) {
      setClientError(
        L({
          pt: 'A nova palavra-passe deve ter pelo menos 10 caracteres, letras maiúsculas e minúsculas, um número e um símbolo especial.',
          en: 'The new password must be at least 10 characters with uppercase and lowercase letters, a number, and a special symbol.',
          fr: 'Le nouveau mot de passe doit contenir au moins 10 caractères, majuscules et minuscules, un chiffre et un symbole spécial.',
        }),
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setClientError(
        L({
          pt: 'A confirmação da palavra-passe não coincide.',
          en: 'Password confirmation does not match.',
          fr: 'La confirmation du mot de passe ne correspond pas.',
        }),
      );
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
      const userLocale = res.data.user.preferences?.locale ?? locale;
      pushToast({
        tone: 'success',
        title: pickLocale(userLocale, {
          pt: 'Palavra-passe actualizada com sucesso',
          en: 'Password updated successfully',
          fr: 'Mot de passe mis à jour avec succès',
        }),
        description: revokeOtherSessions
          ? pickLocale(userLocale, {
              pt: 'As sessões anteriores foram terminadas e o seu workspace foi restaurado.',
              en: 'Previous sessions have been signed out and your workspace was restored.',
              fr: 'Les sessions précédentes ont été fermées et votre espace a été restauré.',
            })
          : pickLocale(userLocale, {
              pt: 'A sua nova palavra-passe está activa.',
              en: 'Your new password is now active.',
              fr: 'Votre nouveau mot de passe est actif.',
            }),
      });
    } catch (err) {
      if (err instanceof KudulaApiError) {
        setProblem(err.problem);
      } else {
        setClientError(
          L({
            pt: 'Não foi possível actualizar a palavra-passe. Tente novamente.',
            en: 'Could not update the password. Please try again.',
            fr: 'Impossible de mettre à jour le mot de passe. Veuillez réessayer.',
          }),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      ratio="asymmetric"
      screenCode={L({
        pt: 'SCR-06 · Redefinição de Nova Palavra-Passe',
        en: 'SCR-06 · Set New Password',
        fr: 'SCR-06 · Nouveau Mot de Passe',
      })}
      leftHeaderBadge={L({
        pt: 'Sessão OTP Validada',
        en: 'OTP Session Validated',
        fr: 'Session OTP Validée',
      })}
      leftContent={
        <div className="space-y-6">
          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
              {L({
                pt: 'Cria a tua nova palavra-passe segura.',
                en: 'Create your new secure password.',
                fr: 'Créez votre nouveau mot de passe sécurisé.',
              })}
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">
              {L({
                pt: 'O teu código OTP foi validado com êxito. Define agora uma nova palavra-passe forte e inédita para voltar a aceder ao teu workspace Kudula.',
                en: 'Your OTP code was verified successfully. Set a strong, unused password to regain access to your Kudula workspace.',
                fr: 'Votre code OTP a été validé avec succès. Définissez un mot de passe fort et inédit pour retrouver votre espace Kudula.',
              })}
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
              <strong className="text-white">
                {L({
                  pt: 'Armazenamento derivado seguro:',
                  en: 'Secure derived storage:',
                  fr: 'Stockage dérivé sécurisé :',
                })}
              </strong>{' '}
              {L({
                pt: 'a nova palavra-passe é protegida com sal único e derivação criptográfica no servidor antes de qualquer persistência.',
                en: 'your new password is protected with a unique salt and server-side cryptographic derivation before storage.',
                fr: 'le nouveau mot de passe est protégé par un sel unique et une dérivation cryptographique côté serveur.',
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
          status="verified"
          label={L({
            pt: 'Sessão OTP validada',
            en: 'OTP session verified',
            fr: 'Session OTP validée',
          })}
        />
      }
      rightContent={
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="space-y-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-status-success)]">
              {L({
                pt: 'Passo 3 de 3 · Nova Credencial',
                en: 'Step 3 of 3 · New Credential',
                fr: 'Étape 3 sur 3 · Nouvel Identifiant',
              })}
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {L({
                pt: 'Define a tua nova palavra-passe',
                en: 'Set your new password',
                fr: 'Définissez votre nouveau mot de passe',
              })}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              {L({
                pt: 'Escolhe uma palavra-passe robusta para a conta ',
                en: 'Choose a strong password for account ',
                fr: 'Choisissez un mot de passe robuste pour le compte ',
              })}
              <strong className="font-mono text-xs text-[var(--color-text-primary)]">
                {verified.maskedEmail}
              </strong>
              {L({
                pt: '. Não reutilizes palavras-passe recentes.',
                en: '. Do not reuse recent passwords.',
                fr: '. Ne réutilisez pas de mots de passe récents.',
              })}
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
            <div className="space-y-1.5">
              <label
                htmlFor="reset-new-password"
                className="block text-xs font-medium text-[var(--color-text-primary)]"
              >
                {L({ pt: 'Nova Palavra-passe', en: 'New Password', fr: 'Nouveau Mot de Passe' })}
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
                  placeholder={L({
                    pt: 'Mínimo 10 caracteres (ex.: Kudula#2026!)',
                    en: 'Minimum 10 characters (e.g. Kudula#2026!)',
                    fr: 'Minimum 10 caractères (ex. : Kudula#2026!)',
                  })}
                  className="h-11 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-10 pr-11 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={
                    showNew
                      ? L({ pt: 'Ocultar palavra-passe', en: 'Hide password', fr: 'Masquer le mot de passe' })
                      : L({ pt: 'Mostrar palavra-passe', en: 'Show password', fr: 'Afficher le mot de passe' })
                  }
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <PasswordStrengthMeter password={newPassword} mode="reset" />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {L({
                    pt: 'Confirmar Nova Palavra-passe',
                    en: 'Confirm New Password',
                    fr: 'Confirmer le Nouveau Mot de Passe',
                  })}
                </label>
                {passwordsMatch && (
                  <span className="inline-flex items-center gap-1 rounded bg-[var(--color-status-success)]/12 px-2 py-0.5 text-[11px] font-medium text-[var(--color-status-success)]">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>
                      {L({
                        pt: 'Palavras-passe coincidem',
                        en: 'Passwords match',
                        fr: 'Mots de passe identiques',
                      })}
                    </span>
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
                  placeholder={L({
                    pt: 'Reintroduz a nova palavra-passe',
                    en: 'Re-enter your new password',
                    fr: 'Saisissez à nouveau le nouveau mot de passe',
                  })}
                  className={`h-11 w-full rounded-lg border bg-[var(--color-bg-surface)] pl-10 pr-11 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none ${
                    passwordsMismatch
                      ? 'border-[var(--color-status-error)]'
                      : 'border-[var(--color-border-strong)] focus:border-[var(--color-action-primary)]'
                  }`}
                />
                <button
                  type="button"
                  aria-label={
                    showConfirm
                      ? L({ pt: 'Ocultar confirmação', en: 'Hide confirmation', fr: 'Masquer la confirmation' })
                      : L({ pt: 'Mostrar confirmação', en: 'Show confirmation', fr: 'Afficher la confirmation' })
                  }
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 p-3.5 text-xs text-[var(--color-text-primary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={revokeOtherSessions}
                onChange={(e) => setRevokeOtherSessions(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[var(--color-border-strong)] accent-[var(--color-action-primary)] shrink-0"
              />
              <span className="leading-relaxed">
                {L({
                  pt: 'Terminar sessões activas em todos os outros dispositivos e revogar tokens de sessão anteriores imediatamente.',
                  en: 'Sign out active sessions on all other devices and revoke previous session tokens immediately.',
                  fr: 'Fermer les sessions actives sur tous les autres appareils et révoquer immédiatement les jetons précédents.',
                })}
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
              {L({
                pt: 'Atualizar Palavra-Passe & Aceder ao Workspace',
                en: 'Update Password & Enter Workspace',
                fr: "Mettre à Jour et Entrer dans l'Espace",
              })}
            </Button>
          </form>
        </div>
      }
    />
  );
}

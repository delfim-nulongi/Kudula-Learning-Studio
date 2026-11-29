import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { pickLocale, type AppLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

interface PasswordStrengthMeterProps {
  password: string;
  /** 'register' uses SCR-03 3-segment meter (8+ chars); 'reset' uses SCR-06 4-segment policy (10+ chars) */
  mode?: 'register' | 'reset';
}

export function evaluatePasswordPolicy(
  password: string,
  mode: 'register' | 'reset',
  locale: AppLocale = 'pt-AO',
) {
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const minLength = mode === 'reset' ? 10 : 8;
  const hasMinLen = password.length >= minLength;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasUpperAndLower = hasUpper && hasLower;
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const hasNumOrSymbol = hasNumber || hasSymbol;
  const hasNumAndSymbol = hasNumber && hasSymbol;

  if (mode === 'register') {
    const score = (hasMinLen ? 1 : 0) + (hasUpper ? 1 : 0) + (hasNumOrSymbol ? 1 : 0);
    return {
      score,
      maxScore: 3,
      isValid: hasMinLen && hasUpper && hasNumOrSymbol,
      label:
        password.length === 0
          ? L({ pt: 'Sem palavra-passe', en: 'No password', fr: 'Aucun mot de passe' })
          : score <= 1
            ? L({ pt: 'Fraca', en: 'Weak', fr: 'Faible' })
            : score === 2
              ? L({ pt: 'Média', en: 'Medium', fr: 'Moyen' })
              : L({ pt: 'Forte e Segura', en: 'Strong & Secure', fr: 'Fort et sécurisé' }),
      rules: [
        {
          id: 'len',
          label: L({ pt: '8+ caracteres', en: '8+ characters', fr: '8+ caractères' }),
          passed: hasMinLen,
        },
        {
          id: 'upper',
          label: L({ pt: 'Maiúscula', en: 'Uppercase', fr: 'Majuscule' }),
          passed: hasUpper,
        },
        {
          id: 'numsym',
          label: L({ pt: 'Número / Símbolo', en: 'Number / Symbol', fr: 'Chiffre / Symbole' }),
          passed: hasNumOrSymbol,
        },
      ],
    };
  }

  const score =
    (hasMinLen ? 1 : 0) +
    (hasUpperAndLower ? 1 : 0) +
    (hasNumAndSymbol ? 1 : 0) +
    (password.length >= 12 ? 1 : 0);

  return {
    score,
    maxScore: 4,
    isValid: hasMinLen && hasUpperAndLower && hasNumAndSymbol,
    label:
      password.length === 0
        ? L({
            pt: 'Introduza uma nova palavra-passe',
            en: 'Enter a new password',
            fr: 'Saisissez un nouveau mot de passe',
          })
        : score <= 1
          ? L({ pt: 'Fraca', en: 'Weak', fr: 'Faible' })
          : score === 2
            ? L({ pt: 'Razoável', en: 'Fair', fr: 'Passable' })
            : score === 3
              ? L({ pt: 'Boa', en: 'Good', fr: 'Bon' })
              : L({ pt: 'Forte e Segura', en: 'Strong & Secure', fr: 'Fort et sécurisé' }),
    rules: [
      {
        id: 'len',
        label: L({
          pt: 'Mínimo de 10 caracteres',
          en: 'Minimum 10 characters',
          fr: 'Minimum 10 caractères',
        }),
        passed: hasMinLen,
      },
      {
        id: 'case',
        label: L({
          pt: 'Maiúsculas e minúsculas',
          en: 'Uppercase and lowercase',
          fr: 'Majuscules et minuscules',
        }),
        passed: hasUpperAndLower,
      },
      {
        id: 'numsym',
        label: L({
          pt: 'Número e símbolo especial',
          en: 'Number and special symbol',
          fr: 'Chiffre et symbole spécial',
        }),
        passed: hasNumAndSymbol,
      },
      {
        id: 'unique',
        label: L({
          pt: 'Inédita nas últimas 3 senhas',
          en: 'Unused in last 3 passwords',
          fr: 'Inédit sur les 3 derniers',
        }),
        passed: hasMinLen && hasNumAndSymbol,
      },
    ],
  };
}

export function PasswordStrengthMeter({
  password,
  mode = 'register',
}: PasswordStrengthMeterProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const result = evaluatePasswordPolicy(password, mode, locale);

  const toneColor =
    password.length === 0
      ? 'text-[var(--color-text-muted)]'
      : result.score <= 1
        ? 'text-[var(--color-status-error)]'
        : result.score < result.maxScore
          ? 'text-[var(--color-status-warning)]'
          : 'text-[var(--color-status-success)]';

  const barFill =
    result.score <= 1
      ? 'bg-[var(--color-status-error)]'
      : result.score < result.maxScore
        ? 'bg-[var(--color-status-warning)]'
        : 'bg-[var(--color-status-success)]';

  return (
    <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-[var(--color-text-secondary)]">
          {L({
            pt: 'Força da palavra-passe',
            en: 'Password strength',
            fr: 'Force du mot de passe',
          })}
        </span>
        <span className={`font-mono font-semibold ${toneColor}`}>{result.label}</span>
      </div>

      <div
        className={`grid gap-1.5 h-1.5 ${mode === 'reset' ? 'grid-cols-4' : 'grid-cols-3'}`}
        aria-hidden="true"
      >
        {Array.from({ length: result.maxScore }).map((_, idx) => (
          <div
            key={idx}
            className={`h-full rounded-full transition-colors duration-200 ${
              password.length > 0 && idx < result.score
                ? barFill
                : 'bg-[var(--color-border-strong)]/60'
            }`}
          />
        ))}
      </div>

      <div
        className={`grid gap-1.5 pt-0.5 text-[11px] ${
          mode === 'reset' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-3'
        }`}
      >
        {result.rules.map((rule) => (
          <div
            key={rule.id}
            className={`flex items-center gap-1.5 ${
              rule.passed
                ? 'text-[var(--color-status-success)] font-medium'
                : 'text-[var(--color-text-muted)]'
            }`}
          >
            {rule.passed ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
            )}
            <span className="truncate">{rule.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

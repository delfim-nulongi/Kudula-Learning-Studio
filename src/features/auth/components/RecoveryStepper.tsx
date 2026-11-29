import React from 'react';
import { AlertCircle, Check, KeyRound, Lock, MailCheck } from 'lucide-react';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

export interface RecoveryStepperProps {
  currentStep: 1 | 2 | 3;
  step2State?: 'pending' | 'active' | 'verified' | 'error';
  maskedEmail?: string;
  maskedPhone?: string | null;
  otpErrorText?: string;
}

/**
 * 3-Step Recovery Audit Stepper shared across SCR-04, SCR-05, SCR-152, and SCR-06.
 * Rendered inside the left deep-navy authority panel.
 */
export function RecoveryStepper({
  currentStep,
  step2State = currentStep > 2 ? 'verified' : currentStep === 2 ? 'active' : 'pending',
  maskedEmail,
  maskedPhone,
  otpErrorText,
}: RecoveryStepperProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const step1Done = currentStep > 1;
  const step3Active = currentStep === 3;

  const contactLine = [maskedEmail, maskedPhone].filter(Boolean).join(' · ');

  return (
    <div className="rounded-xl border border-white/10 bg-[#1B263B]/75 p-5 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#93C5FD]">
          {L({
            pt: 'Etapas de Recuperação',
            en: 'Recovery Steps',
            fr: 'Étapes de Récupération',
          })}
        </span>
        <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
          {L({
            pt: `Passo ${currentStep} de 3`,
            en: `Step ${currentStep} of 3`,
            fr: `Étape ${currentStep} sur 3`,
          })}
        </span>
      </div>

      <ol className="space-y-4">
        {/* Step 1: Account Identification */}
        <li className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
              step1Done
                ? 'bg-[#10B981]/20 text-[#34D399] ring-1 ring-[#10B981]/40'
                : 'bg-[#38BDF8]/20 text-[#38BDF8] ring-1 ring-[#38BDF8]/50'
            }`}
          >
            {step1Done ? <Check className="h-3.5 w-3.5" /> : <MailCheck className="h-3.5 w-3.5" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                {L({
                  pt: '1. Identificação da Conta',
                  en: '1. Account Identification',
                  fr: '1. Identification du Compte',
                })}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                  step1Done
                    ? 'bg-[#10B981]/15 text-[#34D399]'
                    : 'bg-[#38BDF8]/15 text-[#7DD3FC]'
                }`}
              >
                {step1Done
                  ? L({ pt: 'Verificado', en: 'Verified', fr: 'Vérifié' })
                  : L({ pt: 'Em curso', en: 'In progress', fr: 'En cours' })}
              </span>
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[#CBD5E1]">
              {contactLine ||
                L({
                  pt: 'Indique o e-mail ou telemóvel registado',
                  en: 'Enter your registered email or phone',
                  fr: 'Indiquez votre e-mail ou téléphone enregistré',
                })}
            </p>
          </div>
        </li>

        {/* Step 2: 6-Digit OTP Verification */}
        <li
          className={`flex items-start gap-3 rounded-lg transition-colors ${
            step2State === 'active'
              ? 'bg-[#0284C7]/15 p-2.5 -mx-2.5'
              : step2State === 'error'
                ? 'bg-[#EF4444]/15 p-2.5 -mx-2.5'
                : ''
          } ${step2State === 'pending' ? 'opacity-55' : ''}`}
        >
          <span
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
              step2State === 'verified'
                ? 'bg-[#10B981]/20 text-[#34D399] ring-1 ring-[#10B981]/40'
                : step2State === 'error'
                  ? 'bg-[#EF4444]/25 text-[#FCA5A5] ring-1 ring-[#EF4444]/50'
                  : step2State === 'active'
                    ? 'bg-[#38BDF8]/20 text-[#38BDF8] ring-1 ring-[#38BDF8]/50'
                    : 'bg-white/10 text-[#94A3B8]'
            }`}
          >
            {step2State === 'verified' ? (
              <Check className="h-3.5 w-3.5" />
            ) : step2State === 'error' ? (
              <AlertCircle className="h-3.5 w-3.5" />
            ) : (
              <KeyRound className="h-3.5 w-3.5" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                {L({
                  pt: '2. Código OTP de 6 Dígitos',
                  en: '2. 6-Digit OTP Code',
                  fr: '2. Code OTP à 6 Chiffres',
                })}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                  step2State === 'verified'
                    ? 'bg-[#10B981]/15 text-[#34D399]'
                    : step2State === 'error'
                      ? 'bg-[#EF4444]/25 text-[#FECACA]'
                      : step2State === 'active'
                        ? 'bg-[#38BDF8]/20 text-[#BAE6FD]'
                        : 'bg-white/10 text-[#94A3B8]'
                }`}
              >
                {step2State === 'verified'
                  ? L({ pt: 'Validado', en: 'Validated', fr: 'Validé' })
                  : step2State === 'error'
                    ? L({ pt: 'Atenção', en: 'Attention', fr: 'Attention' })
                    : step2State === 'active'
                      ? L({ pt: 'A aguardar', en: 'Awaiting', fr: 'En attente' })
                      : L({ pt: 'Pendente', en: 'Pending', fr: 'À venir' })}
              </span>
            </div>
            <p
              className={`mt-0.5 text-[11px] leading-relaxed ${
                step2State === 'error' ? 'text-[#FECACA]' : 'text-[#CBD5E1]'
              }`}
            >
              {step2State === 'verified'
                ? L({
                    pt: 'Código de uso único validado e consumido com sucesso.',
                    en: 'One-time code validated and consumed successfully.',
                    fr: 'Code à usage unique validé et consommé avec succès.',
                  })
                : step2State === 'error'
                  ? otpErrorText ||
                    L({
                      pt: 'Código inválido ou expirado. Reenvie um novo código.',
                      en: 'Invalid or expired code. Request a new code.',
                      fr: 'Code invalide ou expiré. Renvoyez un nouveau code.',
                    })
                  : L({
                      pt: 'Código temporário com validade de 5 minutos e máximo de 3 tentativas.',
                      en: 'Temporary code valid for 5 minutes with a maximum of 3 attempts.',
                      fr: 'Code temporaire valable 5 minutes avec 3 tentatives maximum.',
                    })}
            </p>
          </div>
        </li>

        {/* Step 3: New Password */}
        <li
          className={`flex items-start gap-3 rounded-lg ${
            step3Active ? 'bg-[#0284C7]/15 p-2.5 -mx-2.5' : 'opacity-55'
          }`}
        >
          <span
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
              step3Active
                ? 'bg-[#38BDF8]/20 text-[#38BDF8] ring-1 ring-[#38BDF8]/50'
                : 'bg-white/10 text-[#94A3B8]'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                {L({
                  pt: '3. Nova Palavra-Passe',
                  en: '3. New Password',
                  fr: '3. Nouveau Mot de Passe',
                })}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                  step3Active ? 'bg-[#38BDF8]/20 text-[#BAE6FD]' : 'bg-white/10 text-[#94A3B8]'
                }`}
              >
                {step3Active
                  ? L({ pt: 'Em curso', en: 'In progress', fr: 'En cours' })
                  : L({ pt: 'Pendente', en: 'Pending', fr: 'À venir' })}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#CBD5E1]">
              {L({
                pt: 'Definição da nova credencial e revogação opcional de sessões antigas.',
                en: 'Set your new credential and optionally revoke older sessions.',
                fr: 'Définition du nouvel identifiant et révocation optionnelle des anciennes sessions.',
              })}
            </p>
          </div>
        </li>
      </ol>
    </div>
  );
}

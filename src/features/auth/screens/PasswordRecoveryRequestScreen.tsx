import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Mail,
  MessageSquare,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { ErrorState } from '@/src/components/ui/States';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  ProblemDetails,
  RecoveryChannel,
  RecoveryRequestResponse,
} from '@/src/types/contracts';
import { AuthSplitShell } from '../components/AuthSplitShell';
import { RecoveryStepper } from '../components/RecoveryStepper';

interface PasswordRecoveryRequestScreenProps {
  initialIdentifier?: string;
  onBackToLogin: () => void;
  onGoRegister: () => void;
  onChallengeCreated: (challenge: RecoveryRequestResponse, identifier: string) => void;
}

/**
 * SCR-04 / SCR-144 — Password Recovery Request
 */
export function PasswordRecoveryRequestScreen({
  initialIdentifier = '',
  onBackToLogin,
  onGoRegister,
  onChallengeCreated,
}: PasswordRecoveryRequestScreenProps) {
  const { locale, pushToast } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const channelOptions = useMemo<
    Array<{
      id: RecoveryChannel;
      label: string;
      desc: string;
      icon: React.ReactNode;
    }>
  >(
    () => [
      {
        id: 'email',
        label: L({ pt: 'E-mail', en: 'Email', fr: 'E-mail' }),
        desc: L({
          pt: 'Código enviado para o e-mail registado',
          en: 'Code sent to your registered email',
          fr: "Code envoyé à l'e-mail enregistré",
        }),
        icon: <Mail className="h-4 w-4" />,
      },
      {
        id: 'sms',
        label: 'SMS',
        desc: L({
          pt: 'Mensagem rápida para telemóvel (+244)',
          en: 'Fast text message to your phone (+244)',
          fr: 'Message rapide sur mobile (+244)',
        }),
        icon: <Smartphone className="h-4 w-4" />,
      },
      {
        id: 'whatsapp',
        label: 'WhatsApp',
        desc: L({
          pt: 'Canal alternativo de confirmação',
          en: 'Alternative verification channel',
          fr: 'Canal alternatif de confirmation',
        }),
        icon: <MessageSquare className="h-4 w-4" />,
      },
    ],
    [locale],
  );

  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [channel, setChannel] = useState<RecoveryChannel>('email');
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);
    setSubmitting(true);
    try {
      const res = await kudulaApi.requestPasswordRecovery({
        identifier: identifier.trim(),
        channel,
      });
      pushToast({
        tone: 'info',
        title: L({ pt: 'Código OTP gerado', en: 'OTP code generated', fr: 'Code OTP généré' }),
        description: L({
          pt: `Enviámos um código de 6 dígitos (válido por 5 minutos) para ${res.data.maskedEmail}.`,
          en: `We sent a 6-digit code (valid for 5 minutes) to ${res.data.maskedEmail}.`,
          fr: `Nous avons envoyé un code à 6 chiffres (valable 5 minutes) à ${res.data.maskedEmail}.`,
        }),
      });
      onChallengeCreated(res.data, identifier.trim());
    } catch (err) {
      if (err instanceof KudulaApiError) {
        setProblem(err.problem);
      } else {
        pushToast({
          tone: 'error',
          title: L({ pt: 'Erro de comunicação', en: 'Communication error', fr: 'Erreur de communication' }),
          description: L({
            pt: 'Não foi possível iniciar o pedido de recuperação.',
            en: 'Could not start the recovery request.',
            fr: 'Impossible de lancer la demande de récupération.',
          }),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      ratio="asymmetric"
      screenCode={L({
        pt: 'SCR-04 · Recuperação de Acesso',
        en: 'SCR-04 · Access Recovery',
        fr: "SCR-04 · Récupération d'Accès",
      })}
      leftHeaderBadge={L({
        pt: 'Recuperação Segura',
        en: 'Secure Recovery',
        fr: 'Récupération Sécurisée',
      })}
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
              {L({
                pt: 'Confirma a tua identidade através de um código temporário de 6 dígitos (OTP) com validade de 5 minutos e utilização única antes de definires uma nova palavra-passe.',
                en: 'Confirm your identity with a one-time 6-digit code (OTP) valid for 5 minutes before setting a new password.',
                fr: "Confirmez votre identité avec un code temporaire à 6 chiffres (OTP) valable 5 minutes à usage unique avant de définir un nouveau mot de passe.",
              })}
            </p>
          </div>

          <RecoveryStepper currentStep={1} step2State="pending" />

          <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-xs text-[#CBD5E1]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
            <p className="leading-relaxed">
              <strong className="text-white">
                {L({
                  pt: 'Proteção anti-reutilização:',
                  en: 'Anti-reuse protection:',
                  fr: 'Protection anti-réutilisation :',
                })}
              </strong>{' '}
              {L({
                pt: 'cada código OTP é armazenado em formato derivado no servidor e invalidado imediatamente após validação ou expiração.',
                en: 'each OTP code is stored in derived format on the server and invalidated immediately upon validation or expiry.',
                fr: 'chaque code OTP est stocké sous forme dérivée sur le serveur et invalidé immédiatement après validation ou expiration.',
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
      rightContent={
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="space-y-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-accent-cyan)]">
              {L({
                pt: 'Passo 1 de 3 · Identificação',
                en: 'Step 1 of 3 · Identification',
                fr: 'Étape 1 sur 3 · Identification',
              })}
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {L({
                pt: 'Esqueceste a tua palavra-passe?',
                en: 'Forgot your password?',
                fr: 'Mot de passe oublié ?',
              })}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              {L({
                pt: 'Indica o e-mail ou número de telemóvel associado à tua conta Kudula para receberes um código de verificação de 6 dígitos.',
                en: 'Enter the email or phone number linked to your Kudula account to receive a 6-digit verification code.',
                fr: 'Indiquez l’e-mail ou le numéro associé à votre compte Kudula pour recevoir un code de vérification à 6 chiffres.',
              })}
            </p>
          </div>

          {problem && <ErrorState problem={problem} onRetry={() => setProblem(null)} />}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="recovery-identifier"
                className="block text-xs font-medium text-[var(--color-text-primary)]"
              >
                {L({
                  pt: 'E-mail ou Telemóvel da conta',
                  en: 'Account Email or Phone',
                  fr: 'E-mail ou Téléphone du compte',
                })}
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="recovery-identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={L({
                    pt: 'ex: estudante@isptec.co.ao ou +244 923 000 000',
                    en: 'e.g. student@isptec.co.ao or +244 923 000 000',
                    fr: 'ex. : etudiant@isptec.co.ao ou +244 923 000 000',
                  })}
                  className="h-11 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-10 pr-4 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {L({
                  pt: 'Pode usar qualquer conta criada no ecrã SCR-03 ou o endereço padrão de demonstração',
                  en: 'You can use any registered account or the default demo address',
                  fr: "Vous pouvez utiliser n'importe quel compte enregistré ou l'adresse démo par défaut",
                })}{' '}
                <button
                  type="button"
                  onClick={() => setIdentifier('equipa@nulongi.ao')}
                  className="font-mono font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
                >
                  equipa@nulongi.ao
                </button>
                .
              </p>
            </div>

            {/* Channel Selection */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[var(--color-text-primary)]">
                {L({
                  pt: 'Canal de recepção do código OTP',
                  en: 'OTP code delivery channel',
                  fr: 'Canal de réception du code OTP',
                })}
              </span>
              <div
                className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                role="radiogroup"
                aria-label={L({ pt: 'Canal OTP', en: 'OTP Channel', fr: 'Canal OTP' })}
              >
                {channelOptions.map((opt) => {
                  const selected = channel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setChannel(opt.id)}
                      className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-text-primary)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)]'
                      }`}
                    >
                      <span className={selected ? 'text-[var(--color-action-primary)]' : ''}>
                        {opt.icon}
                      </span>
                      <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {opt.label}
                      </span>
                      <span className="text-[11px] leading-snug text-[var(--color-text-muted)]">
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              rightIcon={<ArrowRight className="h-4 w-4" />}
              className="w-full"
            >
              {L({
                pt: 'Enviar Código OTP de 6 Dígitos',
                en: 'Send 6-Digit OTP Code',
                fr: 'Envoyer le Code OTP à 6 Chiffres',
              })}
            </Button>
          </form>

          <p className="text-center text-xs text-[var(--color-text-secondary)]">
            {L({ pt: 'Ainda não tens conta?', en: "Don't have an account yet?", fr: 'Pas encore de compte ?' })}{' '}
            <button
              type="button"
              onClick={onGoRegister}
              className="font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
            >
              {L({ pt: 'Criar Nova Conta', en: 'Create New Account', fr: 'Créer un Nouveau Compte' })}
            </button>
          </p>
        </div>
      }
    />
  );
}

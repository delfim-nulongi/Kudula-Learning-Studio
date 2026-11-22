import React, { useState } from 'react';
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

const CHANNEL_OPTIONS: Array<{
  id: RecoveryChannel;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'email',
    label: 'E-mail',
    desc: 'Código enviado para o e-mail registado',
    icon: <Mail className="h-4 w-4" />,
  },
  {
    id: 'sms',
    label: 'SMS',
    desc: 'Mensagem rápida para telemóvel (+244)',
    icon: <Smartphone className="h-4 w-4" />,
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    desc: 'Canal alternativo de confirmação',
    icon: <MessageSquare className="h-4 w-4" />,
  },
];

/**
 * SCR-04 / SCR-144 — Redefinição de Palavra-Passe (Pedido de Recuperação de Acesso)
 */
export function PasswordRecoveryRequestScreen({
  initialIdentifier = '',
  onBackToLogin,
  onGoRegister,
  onChallengeCreated,
}: PasswordRecoveryRequestScreenProps) {
  const { pushToast } = useApp();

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
        title: 'Código OTP gerado',
        description: `Enviámos um código de 6 dígitos (válido por 5 minutos) para ${res.data.maskedEmail}.`,
      });
      onChallengeCreated(res.data, identifier.trim());
    } catch (err) {
      if (err instanceof KudulaApiError) {
        setProblem(err.problem);
      } else {
        pushToast({
          tone: 'error',
          title: 'Erro de comunicação',
          description: 'Não foi possível iniciar o pedido de recuperação.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      ratio="asymmetric"
      screenCode="SCR-04 · Recuperação de Acesso"
      leftHeaderBadge="Recuperação Segura"
      leftContent={
        <div className="space-y-6">
          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
              Recuperação segura e controlada do teu acesso.
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">
              Confirma a tua identidade através de um código temporário de 6 dígitos (OTP) com
              validade de 5 minutos e utilização única antes de definires uma nova palavra-passe.
            </p>
          </div>

          <RecoveryStepper currentStep={1} step2State="pending" />

          <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-xs text-[#CBD5E1]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
            <p className="leading-relaxed">
              <strong className="text-white">Proteção anti-reutilização:</strong> cada código OTP é
              armazenado em formato derivado no servidor e invalidado imediatamente após validação
              ou expiração.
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
      rightContent={
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="space-y-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-accent-cyan)]">
              Passo 1 de 3 · Identificação
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              Esqueceste a tua palavra-passe?
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Indica o e-mail ou número de telemóvel associado à tua conta Kudula para receberes um
              código de verificação de 6 dígitos.
            </p>
          </div>

          {problem && (
            <ErrorState
              problem={problem}
              onRetry={() => setProblem(null)}
            />
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="recovery-identifier"
                className="block text-xs font-medium text-[var(--color-text-primary)]"
              >
                E-mail ou Telemóvel da conta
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
                  placeholder="ex: estudante@isptec.co.ao ou +244 923 000 000"
                  className="h-11 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-10 pr-4 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Pode usar qualquer conta criada no ecrã SCR-03 ou o endereço padrão de demonstração{' '}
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
                Canal de recepção do código OTP
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Canal OTP">
                {CHANNEL_OPTIONS.map((opt) => {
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
              Enviar Código OTP de 6 Dígitos
            </Button>
          </form>

          <p className="text-center text-xs text-[var(--color-text-secondary)]">
            Ainda não tens conta?{' '}
            <button
              type="button"
              onClick={onGoRegister}
              className="font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
            >
              Criar Nova Conta
            </button>
          </p>
        </div>
      }
    />
  );
}

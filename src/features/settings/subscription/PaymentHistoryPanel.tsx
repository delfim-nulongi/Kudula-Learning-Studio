import React from 'react';
import { CheckCircle2, Clock, ExternalLink, ReceiptText, XCircle, Zap } from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { kudulaApi } from '@/src/lib/api/client';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import { formatPlanPriceKz } from '@/src/lib/commercial/planCatalog';
import { useApp } from '@/src/stores/appContext';

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function PaymentHistoryPanel() {
  const { locale } = useApp();
  const { billingStatus, openCheckoutModal } = useCommercial();
  const proofs = billingStatus?.paymentProofs ?? [];

  return (
    <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 sm:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
            <ReceiptText className="h-5 w-5" />
          </div>
          <div className="space-y-1 max-w-2xl">
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              Histórico de Pagamentos (Multicaixa Express)
            </h3>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Consulta todos os comprovativos submetidos na tua conta, o estado de validação e a
              validade do teu plano ou Passe de 7 Dias.
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="primary"
          onClick={() => openCheckoutModal({ planId: 'exam_pass_7d' })}
          leftIcon={<Zap className="h-3.5 w-3.5" />}
        >
          Ver Planos / Ativar Passe
        </Button>
      </div>

      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <p className="text-[11px] text-[var(--color-text-muted)]">Comprovativos registados</p>
          <p className="mt-1 font-bold text-[var(--color-text-primary)] tabular-nums">
            {proofs.length}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--color-text-muted)]">Estado atual</p>
          <p className="mt-1 font-bold text-[var(--color-text-primary)]">
            {billingStatus?.status === 'pending_verification'
              ? `${billingStatus.planName} (Em verificação · 24h)`
              : billingStatus?.status === 'active'
                ? `${billingStatus.planName} (Ativo)`
                : 'Plano Grátis (0 Kz)'}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--color-text-muted)]">Validade do acesso</p>
          <p className="mt-1 text-[var(--color-text-secondary)]">
            {billingStatus?.expiresAt ? formatDate(billingStatus.expiresAt) : 'Sem expiração'}
          </p>
        </div>
      </div>

      {proofs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] p-6 text-center text-xs text-[var(--color-text-secondary)]">
          Ainda não submeteste nenhum comprovativo Multicaixa Express. Podes ativar o{' '}
          <strong>Passe Modo Exame — 7 Dias (5.000 Kz)</strong> ou um plano pré-pago de 30 dias a
          qualquer momento, sem fidelização e sem dívida acumulada.
        </div>
      ) : (
        <div className="space-y-2.5">
          {proofs.map((proof) => (
            <div
              key={proof.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-[var(--color-action-primary)]">
                    {proof.referenceCode}
                  </span>
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {proof.planName}
                  </span>
                  <span className="font-bold text-[var(--color-text-primary)] tabular-nums">
                    {formatPlanPriceKz(proof.amountKz, locale)}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  Enviado em {formatDate(proof.createdAt)} · Válido até{' '}
                  {formatDate(proof.expiresAt)}
                </p>
                {proof.rejectionReason && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    Motivo: {proof.rejectionReason}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {proof.status === 'pending_verification' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                    <Clock className="h-3 w-3" />
                    <span>Em verificação</span>
                  </span>
                )}
                {proof.status === 'approved' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Confirmado</span>
                  </span>
                )}
                {proof.status === 'rejected' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-1 text-[10.5px] font-bold text-red-700 dark:text-red-300">
                    <XCircle className="h-3 w-3" />
                    <span>Rejeitado</span>
                  </span>
                )}
                <a
                  href={kudulaApi.getPaymentProofFileUrl(proof.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)]"
                >
                  <span>Talão</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

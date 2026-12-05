import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import { formatPlanPriceKz } from '@/src/lib/commercial/planCatalog';
import { useApp } from '@/src/stores/appContext';
import type { AdminPaymentProofRecord, PaymentProofStatus } from '@/src/types/contracts';

function formatDateTime(iso: string): string {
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

/**
 * Protected Admin Fast-Validation Panel ("Mini-Painel de Validação Rápida").
 * Accessible exclusively to admins (is_admin / founder email), enforced server-side on /api/v1/admin/payment-proofs/*.
 */
export function AdminPaymentProofsPanel() {
  const { locale, pushToast } = useApp();
  const { isAdmin, refreshBillingStatus } = useCommercial();

  const [filter, setFilter] = useState<PaymentProofStatus | 'all'>('pending_verification');
  const [items, setItems] = useState<AdminPaymentProofRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewProof, setPreviewProof] = useState<AdminPaymentProofRecord | null>(null);

  const loadProofs = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const res = await kudulaApi.listAdminPaymentProofs(filter);
      setItems(res.data);
    } catch (err) {
      setError(getReadableApiError(err, locale));
    } finally {
      setLoading(false);
    }
  }, [filter, isAdmin, locale]);

  useEffect(() => {
    void loadProofs();
  }, [loadProofs]);

  if (!isAdmin) {
    return (
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 text-center space-y-2">
        <ShieldCheck className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
        <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
          Área restrita a administradores
        </h3>
        <p className="text-xs text-[var(--color-text-secondary)]">
          A validação de comprovativos Multicaixa Express é acessível apenas para contas
          administradoras autorizadas.
        </p>
      </section>
    );
  }

  const handleApprove = async (proof: AdminPaymentProofRecord) => {
    setBusyId(proof.id);
    try {
      const res = await kudulaApi.approveAdminPaymentProof(proof.id);
      setItems((prev) =>
        prev
          .map((item) => (item.id === proof.id ? res.data : item))
          .filter((item) => filter === 'all' || item.status === filter),
      );
      if (previewProof?.id === proof.id) {
        setPreviewProof(res.data);
      }
      await refreshBillingStatus();
      const daysLabel = proof.planId === 'exam_pass_7d' ? '7 dias' : '30 dias';
      pushToast({
        tone: 'success',
        title: `Comprovativo ${proof.referenceCode} aprovado`,
        description: `Acesso estendido para ${daysLabel} na conta de ${proof.userName}.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao aprovar comprovativo',
        description: getReadableApiError(err, locale),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (proof: AdminPaymentProofRecord) => {
    setBusyId(proof.id);
    try {
      const res = await kudulaApi.rejectAdminPaymentProof(proof.id);
      setItems((prev) =>
        prev
          .map((item) => (item.id === proof.id ? res.data : item))
          .filter((item) => filter === 'all' || item.status === filter),
      );
      if (previewProof?.id === proof.id) {
        setPreviewProof(res.data);
      }
      await refreshBillingStatus();
      pushToast({
        tone: 'warning',
        title: `Comprovativo ${proof.referenceCode} rejeitado`,
        description: `O acesso provisório de ${proof.userName} foi revogado de imediato.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao rejeitar comprovativo',
        description: getReadableApiError(err, locale),
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                Validação Rápida — Multicaixa Express (Admin)
              </h3>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Verifica o talão recebido e aprova (estendendo para 7 ou 30 dias) ou rejeita
                (revogando o acesso provisório) com 1 clique.
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={loading}
            onClick={() => void loadProofs()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Atualizar
          </Button>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'pending_verification', label: 'Em verificação' },
              { id: 'approved', label: 'Aprovados' },
              { id: 'rejected', label: 'Rejeitados' },
              { id: 'all', label: 'Todos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[var(--color-bg-navy)] text-white'
                  : 'border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--color-text-secondary)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--color-action-primary)]" />
            <span>A carregar comprovativos...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-8 text-center space-y-1.5">
            <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500" />
            <p className="text-xs font-bold text-[var(--color-text-primary)]">
              Nenhum comprovativo nesta fila
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              Todos os pedidos com este estado já foram processados.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((proof) => {
              const isPending = proof.status === 'pending_verification';
              const isBusy = busyId === proof.id;
              const extendLabel =
                proof.planId === 'exam_pass_7d'
                  ? 'Aprovar (Estender para 7 dias)'
                  : 'Aprovar (Estender para 30 dias)';

              return (
                <article
                  key={proof.id}
                  className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[var(--color-action-primary)]">
                        {proof.referenceCode}
                      </span>
                      <span className="rounded-full bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--color-text-primary)] tabular-nums">
                        {formatPlanPriceKz(proof.amountKz, locale)} · {proof.planName}
                      </span>
                      {proof.status === 'pending_verification' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                          <Clock className="h-3 w-3" />
                          <span>Em verificação</span>
                        </span>
                      )}
                      {proof.status === 'approved' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Aprovado</span>
                        </span>
                      )}
                      {proof.status === 'rejected' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:text-red-300">
                          <XCircle className="h-3 w-3" />
                          <span>Rejeitado</span>
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                      {proof.userName}{' '}
                      <span className="font-normal text-[var(--color-text-secondary)]">
                        ({proof.userEmail})
                      </span>
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                      <span>Enviado: {formatDateTime(proof.createdAt)}</span>
                      <span>Expira: {formatDateTime(proof.expiresAt)}</span>
                      {proof.payerPhone && <span>Tel. pagador: {proof.payerPhone}</span>}
                      <span>Ficheiro: {proof.proofFilename}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setPreviewProof(proof)}
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                    >
                      Ver Talão
                    </Button>

                    {isPending && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          loading={isBusy}
                          disabled={busyId !== null}
                          onClick={() => void handleApprove(proof)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        >
                          {extendLabel}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          loading={isBusy}
                          disabled={busyId !== null}
                          onClick={() => void handleReject(proof)}
                          className="border-red-500/40 text-red-700 dark:text-red-300 hover:bg-red-500/10"
                          leftIcon={<XCircle className="h-3.5 w-3.5" />}
                        >
                          Rejeitar (Revogar acesso)
                        </Button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Receipt Preview Modal (strictly same-origin authenticated proxy) */}
      {previewProof && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pré-visualização do comprovativo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewProof(null);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-navy)] px-4 py-3 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-[#39B8FD] shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">
                    Talão {previewProof.referenceCode} ·{' '}
                    {formatPlanPriceKz(previewProof.amountKz, locale)}
                  </p>
                  <p className="truncate text-[11px] text-slate-300">
                    {previewProof.userName} ({previewProof.userEmail})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                aria-label="Fechar pré-visualização"
                className="rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-[380px] flex-1 overflow-auto bg-[var(--color-bg-canvas)] p-4 flex items-center justify-center">
              {previewProof.proofMimeType.startsWith('image/') ? (
                <img
                  src={kudulaApi.getPaymentProofFileUrl(previewProof.id)}
                  alt={`Comprovativo ${previewProof.referenceCode}`}
                  className="max-h-[64vh] w-auto rounded-xl border border-[var(--color-border-default)] shadow-md object-contain"
                />
              ) : (
                <iframe
                  title={`Comprovativo PDF ${previewProof.referenceCode}`}
                  src={kudulaApi.getPaymentProofFileUrl(previewProof.id)}
                  className="h-[64vh] w-full rounded-xl border border-[var(--color-border-default)] bg-white"
                />
              )}
            </div>

            {previewProof.status === 'pending_verification' && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-3">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={busyId === previewProof.id}
                  disabled={busyId !== null}
                  onClick={() => void handleReject(previewProof)}
                  className="border-red-500/40 text-red-700 dark:text-red-300 hover:bg-red-500/10"
                  leftIcon={<XCircle className="h-3.5 w-3.5" />}
                >
                  Rejeitar (Revogar acesso)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  loading={busyId === previewProof.id}
                  disabled={busyId !== null}
                  onClick={() => void handleApprove(previewProof)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                >
                  {previewProof.planId === 'exam_pass_7d'
                    ? 'Aprovar (Estender para 7 dias)'
                    : 'Aprovar (Estender para 30 dias)'}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  FileUp,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import {
  EXAM_PASS_7D_PLAN,
  formatPlanPriceKz,
  PLAN_CATALOG,
  PREPAID_BADGE_COPY,
  PREPAID_EXPIRY_NOTE_COPY,
} from '@/src/lib/commercial/planCatalog';
import { useApp } from '@/src/stores/appContext';
import type { PaidMonetizationPlanId, PaymentProofRecord } from '@/src/types/contracts';

const PLACEHOLDER_IBAN = 'AO06.0000.0000.0000.0000.0000.0';
const DEFAULT_EXPRESS_IBAN = '0040 0000 5626 4261 101 69';

const ENV_EXPRESS_PHONE =
  (import.meta.env.VITE_EXPRESS_PHONE as string | undefined)?.trim() || '923 000 000';
const RAW_ENV_IBAN = (import.meta.env.VITE_EXPRESS_IBAN as string | undefined)?.trim();
const ENV_EXPRESS_IBAN =
  RAW_ENV_IBAN && RAW_ENV_IBAN !== PLACEHOLDER_IBAN ? RAW_ENV_IBAN : DEFAULT_EXPRESS_IBAN;
const ENV_EXPRESS_HOLDER =
  (import.meta.env.VITE_EXPRESS_HOLDER as string | undefined)?.trim() ||
  'Kudula Learning Studio, Lda.';

function generateOrderReference(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = new Uint8Array(4);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[bytes[i] % chars.length];
    }
  } else {
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return `KUD-${suffix}`;
}

const PAID_PLAN_META: Record<
  PaidMonetizationPlanId,
  { name: string; priceKz: number; periodLabel: string; durationNote: string }
> = {
  exam_pass_7d: {
    name: 'Passe Modo Exame — 7 Dias',
    priceKz: 5000,
    periodLabel: 'Acesso pré-pago · 7 dias (168h)',
    durationNote: PREPAID_BADGE_COPY,
  },
  essential: {
    name: 'Plano Base / Académico',
    priceKz: 15000,
    periodLabel: 'Acesso pré-pago · 30 dias',
    durationNote: PREPAID_BADGE_COPY,
  },
  pro: {
    name: 'Plano Pro / Avançado',
    priceKz: 20000,
    periodLabel: 'Acesso pré-pago · 30 dias',
    durationNote: PREPAID_BADGE_COPY,
  },
  premium: {
    name: 'Plano Premium / Profissional',
    priceKz: 30000,
    periodLabel: 'Acesso pré-pago · 30 dias',
    durationNote: PREPAID_BADGE_COPY,
  },
};

/**
 * 2-Step Prepaid Plans & Multicaixa Express Local Checkout Modal:
 * - Step 1: Featured 7-Day Exam Mode Pass (5.000 Kz) + 4 Prepaid Plans (Free, Base 15.000 Kz, Pro 20.000 Kz, Premium 30.000 Kz)
 * - Step 2: Multicaixa Express transfer details (copyable) + unique KUD-XXXX ref + proof upload (PDF/JPG/PNG)
 * - Confirmation: Immediate 24h Trust Liberation message
 */
export function PlansCheckoutModal() {
  const { locale, pushToast } = useApp();
  const {
    checkoutModalOpen,
    checkoutInitialPlanId,
    checkoutTriggerReason,
    closeCheckoutModal,
    billingStatus,
    applyBillingSnapshot,
  } = useCommercial();

  const [step, setStep] = useState<'plans' | 'checkout' | 'success'>('plans');
  const [selectedPlanId, setSelectedPlanId] = useState<PaidMonetizationPlanId>('exam_pass_7d');
  const [referenceCode, setReferenceCode] = useState<string>(() => generateOrderReference());
  const [payerPhone, setPayerPhone] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedProof, setSubmittedProof] = useState<PaymentProofRecord | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!checkoutModalOpen) return;
    setSubmitError(null);
    setSubmittedProof(null);
    setProofFile(null);
    setPayerPhone('');
    setCopiedKey(null);
    setReferenceCode(generateOrderReference());
    if (checkoutInitialPlanId) {
      setSelectedPlanId(checkoutInitialPlanId);
      setStep('plans');
    } else {
      setSelectedPlanId('exam_pass_7d');
      setStep('plans');
    }
  }, [checkoutModalOpen, checkoutInitialPlanId]);

  useEffect(() => {
    if (!checkoutModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        closeCheckoutModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkoutModalOpen, submitting, closeCheckoutModal]);

  const currentPlanCode = billingStatus?.planCode ?? 'free';
  const currentStatus = billingStatus?.status ?? 'free';
  const selectedMeta = PAID_PLAN_META[selectedPlanId];

  const handleCopyField = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch {
      pushToast({
        tone: 'warning',
        title: 'Não foi possível copiar automaticamente',
        description: `Copia manualmente: ${value}`,
      });
    }
  };

  const handleSelectPaidPlan = (planId: PaidMonetizationPlanId) => {
    setSelectedPlanId(planId);
    setSubmitError(null);
    setReferenceCode(generateOrderReference());
    setStep('checkout');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSubmitError(null);
    if (!file) {
      setProofFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    const validExt =
      lower.endsWith('.pdf') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.png');
    if (!validExt) {
      setSubmitError('Formato inválido. Envia o talão em PDF, JPG ou PNG.');
      setProofFile(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setSubmitError('O comprovativo ultrapassa 10 MB. Escolhe um ficheiro mais leve.');
      setProofFile(null);
      return;
    }
    setProofFile(file);
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofFile || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await kudulaApi.submitPaymentProof({
        planId: selectedPlanId,
        referenceCode,
        payerPhone: payerPhone.trim() || undefined,
        file: proofFile,
      });
      applyBillingSnapshot(res.data.billing);
      setSubmittedProof(res.data.proof);
      setStep('success');
      pushToast({
        tone: 'success',
        title: 'Acesso libertado por 24 horas!',
        description: `Comprovativo ${res.data.proof.referenceCode} recebido com sucesso.`,
      });
    } catch (err) {
      setSubmitError(getReadableApiError(err, locale));
    } finally {
      setSubmitting(false);
    }
  };

  const originalPlans = useMemo(() => PLAN_CATALOG, []);

  if (!checkoutModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kudula-checkout-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-5 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          closeCheckoutModal();
        }
      }}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
        {/* Modal Top Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-navy)] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 'checkout' && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep('plans')}
                aria-label="Voltar à escolha de planos"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#39B8FD]">
                {step === 'plans'
                  ? 'Passo 1 de 2 · Planos Kudula Learning Studio'
                  : step === 'checkout'
                    ? 'Passo 2 de 2 · Pagamento Multicaixa Express'
                    : 'Liberação Imediata Ativada'}
              </p>
              <h2
                id="kudula-checkout-modal-title"
                className="truncate text-base font-bold text-white"
              >
                {step === 'plans'
                  ? 'Escolhe o teu plano ou ativa o Passe de 7 Dias'
                  : step === 'checkout'
                    ? `Transferência Multicaixa Express · ${formatPlanPriceKz(selectedMeta.priceKz, locale)}`
                    : 'Comprovativo recebido — acesso provisório ativo!'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={closeCheckoutModal}
            aria-label="Fechar modal de planos"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
          {/* Active Pending Verification Notice */}
          {step === 'plans' && currentStatus === 'pending_verification' && billingStatus?.latestProof && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  Passe Ativo (Em verificação) — Ref. {billingStatus.latestProof.referenceCode}
                </p>
                <p className="opacity-90">
                  O teu acesso provisório de 24h para <strong>{billingStatus.planName}</strong> está
                  ativo. Assim que a nossa equipa validar o talão no Express, os restantes dias ficam
                  confirmados automaticamente.
                </p>
              </div>
            </div>
          )}

          {/* Soft-Paywall Contextual Trigger Banner */}
          {step === 'plans' && checkoutTriggerReason && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-container)]/70 p-3.5 text-xs text-[var(--color-text-primary)]">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
              <div className="space-y-0.5">
                <p className="font-bold text-[var(--color-action-primary)]">
                  Desbloqueia o acesso completo agora mesmo
                </p>
                <p className="leading-relaxed text-[var(--color-text-secondary)]">
                  {checkoutTriggerReason}
                </p>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* STEP 1: PLAN SELECTION (Featured 7-Day Pass + 4 Original Plans)  */}
          {/* ================================================================ */}
          {step === 'plans' && (
            <>
              {/* Featured Standalone Card: Passe Modo Exame — 7 Dias (5.000 Kz) */}
              <section className="relative overflow-hidden rounded-2xl border-2 border-emerald-500/70 bg-gradient-to-br from-emerald-500/10 via-[var(--color-bg-surface)] to-amber-500/10 p-5 shadow-sm">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  <div className="space-y-3 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        <Sparkles className="h-3 w-3" />
                        <span>Curta Duração · Modo Exame</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                        {PREPAID_BADGE_COPY}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-lg font-extrabold text-[var(--color-text-primary)]">
                        {EXAM_PASS_7D_PLAN.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                        Acesso intensivo focado em simulados diagnósticos e revisão rápida durante{' '}
                        <strong>7 dias corridos (168 horas)</strong>.
                      </p>
                    </div>

                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[var(--color-text-primary)]">
                      {EXAM_PASS_7D_PLAN.features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{feat.pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex shrink-0 flex-col items-start lg:items-end justify-between gap-3 rounded-xl border border-emerald-500/25 bg-[var(--color-bg-surface)]/90 p-4 lg:min-w-[220px]">
                    <div className="lg:text-right">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Passe Pré-Pago · 7 Dias
                      </p>
                      <p className="text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] tabular-nums">
                        {formatPlanPriceKz(EXAM_PASS_7D_PLAN.monthlyPrice, locale)}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        / 7 dias · Ativação via Multicaixa Express
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      disabled={currentStatus === 'pending_verification'}
                      onClick={() => handleSelectPaidPlan('exam_pass_7d')}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                      leftIcon={<Zap className="h-4 w-4" />}
                    >
                      {currentPlanCode === 'exam_pass_7d' && currentStatus === 'active'
                        ? 'Renovar Passe 7 Dias'
                        : `Ativar Passe — ${formatPlanPriceKz(EXAM_PASS_7D_PLAN.monthlyPrice, locale)}`}
                    </Button>
                  </div>
                </div>
              </section>

              {/* 4 Prepaid Plans Grid (Free 0 Kz, Base/Académico 15.000 Kz, Pro/Avançado 20.000 Kz, Premium/Profissional 30.000 Kz) */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Planos Pré-Pagos de 30 Dias &amp; Plano Grátis
                  </h3>
                  <span className="text-[11px] text-[var(--color-text-secondary)]">
                    {PREPAID_BADGE_COPY}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {originalPlans.map((plan) => {
                    const isCurrent = currentPlanCode === plan.code;
                    const isFree = plan.code === 'free';
                    const isHighlighted = plan.code === 'pro';

                    return (
                      <article
                        key={plan.id}
                        className={`flex flex-col justify-between gap-4 rounded-xl border p-4 transition-colors ${
                          isHighlighted
                            ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)]/35'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between gap-1">
                              <h4 className="text-sm font-bold text-[var(--color-text-primary)]">
                                {plan.name}
                              </h4>
                              {isCurrent && (
                                <span className="rounded-full bg-[var(--color-bg-navy)] px-2 py-0.5 text-[9.5px] font-bold text-white">
                                  Atual
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--color-text-secondary)] leading-snug">
                              {isFree ? plan.audience.pt : PREPAID_BADGE_COPY}
                            </p>
                          </div>

                          <div className="border-y border-[var(--color-border-default)] py-2.5">
                            <p className="text-xl font-extrabold text-[var(--color-text-primary)] tabular-nums">
                              {formatPlanPriceKz(plan.monthlyPrice, locale)}
                            </p>
                            <p className="text-[10.5px] text-[var(--color-text-muted)]">
                              {isFree ? 'Acesso base gratuito · Sem custos' : '/ 30 dias · Pagamento pré-pago'}
                            </p>
                          </div>

                          <ul className="space-y-1.5 text-[11px] text-[var(--color-text-secondary)]">
                            {isFree ? (
                              <>
                                <li className="flex items-start gap-1.5">
                                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--color-action-primary)]" />
                                  <span>3 documentos (até 50 págs./ficheiro)</span>
                                </li>
                                <li className="flex items-start gap-1.5">
                                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--color-action-primary)]" />
                                  <span>Amostra Modo Exame (5 P&amp;R / 3 questões, ecrã)</span>
                                </li>
                                <li className="flex items-start gap-1.5">
                                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--color-action-primary)]" />
                                  <span>2 min de teste no Kudu Voice</span>
                                </li>
                              </>
                            ) : (
                              <>
                                {plan.features.slice(0, 3).map((feat, idx) => (
                                  <li key={idx} className="flex items-start gap-1.5">
                                    <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--color-action-primary)]" />
                                    <span>{feat.pt}</span>
                                  </li>
                                ))}
                                <li className="flex items-start gap-1.5 font-semibold text-[var(--color-text-primary)]">
                                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                                  <span>Modo Exame completo + PDF Leve</span>
                                </li>
                              </>
                            )}
                          </ul>
                        </div>

                        {isFree ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled
                            className="w-full"
                          >
                            {isCurrent ? 'Plano Atual' : 'Plano Base'}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant={isHighlighted ? 'primary' : 'secondary'}
                            disabled={currentStatus === 'pending_verification'}
                            onClick={() =>
                              handleSelectPaidPlan(plan.code as PaidMonetizationPlanId)
                            }
                            className="w-full"
                          >
                            {isCurrent ? 'Renovar via Express' : `Escolher ${plan.name}`}
                          </Button>
                        )}
                      </article>
                    );
                  })}
                </div>
                <div className="flex items-start gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[var(--color-text-secondary)]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
                  <p>{PREPAID_EXPIRY_NOTE_COPY}</p>
                </div>
              </section>
            </>
          )}

          {/* ================================================================ */}
          {/* STEP 2: MULTICAIXA EXPRESS TRANSFER & PROOF UPLOAD               */}
          {/* ================================================================ */}
          {step === 'checkout' && (
            <form onSubmit={handleSubmitProof} className="space-y-4">
              {/* Order Summary Card */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Plano Selecionado
                  </p>
                  <p className="text-base font-bold text-[var(--color-text-primary)]">
                    {selectedMeta.name}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {selectedMeta.periodLabel} · {selectedMeta.durationNote}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Valor Exato a Transferir
                  </p>
                  <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatPlanPriceKz(selectedMeta.priceKz, locale)}
                  </p>
                </div>
              </div>

              {/* Multicaixa Express Transfer Details with Copy Buttons */}
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-[var(--color-action-primary)]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                    Dados para Transferência (Multicaixa Express / IBAN)
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {[
                    {
                      key: 'phone',
                      label: 'Telemóvel Multicaixa Express',
                      value:
                        billingStatus?.paymentInstructions?.phone &&
                        billingStatus.paymentInstructions.phone !== '923 000 000'
                          ? billingStatus.paymentInstructions.phone
                          : ENV_EXPRESS_PHONE,
                    },
                    {
                      key: 'iban',
                      label: 'IBAN (Transferência Bancária)',
                      value:
                        billingStatus?.paymentInstructions?.iban &&
                        billingStatus.paymentInstructions.iban !== PLACEHOLDER_IBAN
                          ? billingStatus.paymentInstructions.iban
                          : ENV_EXPRESS_IBAN,
                    },
                    {
                      key: 'holder',
                      label: 'Titular da Conta',
                      value:
                        billingStatus?.paymentInstructions?.holder &&
                        billingStatus.paymentInstructions.holder !== 'Kudula Learning Studio, Lda.'
                          ? billingStatus.paymentInstructions.holder
                          : ENV_EXPRESS_HOLDER,
                    },
                    {
                      key: 'ref',
                      label: 'Código de Referência Único (Incluir na descrição)',
                      value: referenceCode,
                      highlight: true,
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${
                        item.highlight
                          ? 'border-[var(--color-action-primary)]/45 bg-[var(--color-bg-container)]/60'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                          {item.label}
                        </p>
                        <p
                          className={`break-words select-all font-mono text-xs font-bold leading-snug ${
                            item.highlight
                              ? 'text-[var(--color-action-primary)]'
                              : 'text-[var(--color-text-primary)]'
                          }`}
                        >
                          {item.value}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyField(item.key, item.value)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          copiedKey === item.key
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)]'
                        }`}
                      >
                        {copiedKey === item.key ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Proof Upload & Optional Payer Phone */}
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[var(--color-text-primary)]">
                    Comprovativo do Multicaixa Express (Obrigatório) *
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,application/pdf,image/jpeg,image/png,.jpg,.jpeg,.png"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 border-dashed p-4 text-left transition-colors cursor-pointer ${
                      proofFile
                        ? 'border-emerald-500/60 bg-emerald-500/8'
                        : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] hover:border-[var(--color-action-primary)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          proofFile
                            ? 'bg-emerald-500/15 text-emerald-600'
                            : 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                        }`}
                      >
                        {proofFile ? (
                          <FileCheck2 className="h-5 w-5" />
                        ) : (
                          <FileUp className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                          {proofFile
                            ? proofFile.name
                            : 'Clica para carregar o talão (PDF, JPG ou PNG)'}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-secondary)]">
                          {proofFile
                            ? `${Math.max(1, Math.round(proofFile.size / 1024))} KB · Pronto para envio seguro`
                            : 'Tamanho máximo 10 MB · Armazenado em cofre privado'}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-text-primary)]">
                      {proofFile ? 'Alterar' : 'Escolher'}
                    </span>
                  </button>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="kudula-payer-phone"
                    className="block text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    Número de telefone pagador (Opcional — acelera a validação)
                  </label>
                  <input
                    id="kudula-payer-phone"
                    type="tel"
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="Ex.: +244 923 123 456"
                    maxLength={28}
                    className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>

                {/* 24h Immediate Trust Liberation Guarantee */}
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-2.5 text-[11px] text-emerald-900 dark:text-emerald-200">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    <strong>Liberação imediata sob confiança (24h):</strong> assim que enviares o
                    comprovativo, o teu acesso é desbloqueado na hora para estudares já, enquanto
                    validamos a transferência.
                  </span>
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={submitting}
                  onClick={() => setStep('plans')}
                  className="w-full sm:w-auto"
                >
                  Voltar aos planos
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={submitting}
                  disabled={!proofFile || submitting}
                  className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white"
                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                >
                  Enviar Comprovativo e Libertar Acesso Agora
                </Button>
              </div>
            </form>
          )}

          {/* ================================================================ */}
          {/* STEP 3: IMMEDIATE 24H TRUST LIBERATION CONFIRMATION              */}
          {/* ================================================================ */}
          {step === 'success' && (
            <div className="mx-auto max-w-xl py-4 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-8 w-8" />
              </div>

              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/12 px-3 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Passe Ativo (Em verificação · 24h)</span>
                </span>
                <h3 className="text-lg font-extrabold text-[var(--color-text-primary)]">
                  Acesso desbloqueado imediatamente!
                </h3>
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  Comprovativo recebido! O teu acesso já foi libertado provisoriamente por 24 horas.
                  Assim que validarmos a transferência no Express, os restantes dias ficam
                  confirmados automaticamente.
                </p>
              </div>

              {submittedProof && (
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-left text-xs grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                      Plano Ativado
                    </p>
                    <p className="font-bold text-[var(--color-text-primary)]">
                      {submittedProof.planName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                      Valor / Referência
                    </p>
                    <p className="font-mono font-bold text-[var(--color-action-primary)]">
                      {formatPlanPriceKz(submittedProof.amountKz, locale)} ·{' '}
                      {submittedProof.referenceCode}
                    </p>
                  </div>
                </div>
              )}

              <Button
                type="button"
                variant="primary"
                onClick={closeCheckoutModal}
                className="w-full sm:w-auto px-8"
              >
                Continuar a Estudar Agora
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

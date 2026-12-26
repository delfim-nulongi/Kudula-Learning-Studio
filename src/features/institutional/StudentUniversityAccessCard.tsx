import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Loader2,
  Ticket,
} from 'lucide-react';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import { formatReportShortDate } from '@/src/lib/institutional/reportExport';
import { useApp } from '@/src/stores/appContext';
import type {
  JoinClassByCodeResponse,
  PlanTier,
  RedeemVoucherResponse,
} from '@/src/types/contracts';

interface StudentUniversityAccessCardProps {
  compact?: boolean;
}

const PLAN_LABELS: Record<PlanTier, string> = {
  free: 'Plano Grátis',
  exam_mode: 'Passe Modo Exame',
  academic: 'Plano Académico (Base)',
  pro: 'Plano Pro (Avançado)',
  premium: 'Plano Premium (Profissional)',
};

function readInitialJoinCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('codigo') ?? params.get('code') ?? '';
  return raw.trim().toUpperCase().slice(0, 40);
}

function getApiErrorDetail(err: unknown, fallback: string): string {
  if (err instanceof KudulaApiError) {
    return err.problem.detail || err.problem.title || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function StudentUniversityAccessCard({
  compact = false,
}: StudentUniversityAccessCardProps) {
  const { navigate, hasInstitutionalAccess, refreshInstitutionalAccess } = useApp();
  const { refreshBillingStatus } = useCommercial();

  // Extension 1 — Join Class by Code
  const [joinCode, setJoinCode] = useState<string>(() => readInitialJoinCodeFromUrl());
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<JoinClassByCodeResponse | null>(null);
  const [urlDetectedInvite, setUrlDetectedInvite] = useState<boolean>(
    () => readInitialJoinCodeFromUrl().length >= 4,
  );

  // Extension 2 — Redeem Institutional Voucher
  const [voucherCode, setVoucherCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [voucherSuccess, setVoucherSuccess] = useState<RedeemVoucherResponse | null>(null);

  useEffect(() => {
    const codeFromUrl = readInitialJoinCodeFromUrl();
    if (codeFromUrl.length >= 4) {
      setJoinCode(codeFromUrl);
      setUrlDetectedInvite(true);
    }
  }, []);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoinSuccess(null);
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      setJoinError('Introduza um código de turma válido (ex.: UAN-FIN-2027).');
      return;
    }
    setJoining(true);
    try {
      const res = await kudulaApi.joinClassByCode(cleaned);
      setJoinSuccess(res.data);
      setJoinCode('');
      setUrlDetectedInvite(false);
      await refreshInstitutionalAccess().catch(() => undefined);
      // Clean ?codigo=... from URL once enrolled
      if (typeof window !== 'undefined' && window.location.search.includes('codigo=')) {
        const url = new URL(window.location.href);
        url.searchParams.delete('codigo');
        if (/^\/entrar(\/|$)/i.test(url.pathname)) {
          url.pathname = '/';
        }
        window.history.replaceState({}, '', `${url.pathname}${url.search}`);
      }
    } catch (err) {
      setJoinError(
        getApiErrorDetail(err, 'Não foi possível entrar na turma com este código.'),
      );
    } finally {
      setJoining(false);
    }
  };

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoucherError(null);
    setVoucherSuccess(null);
    const cleaned = voucherCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      setVoucherError('Introduza o código do voucher institucional completo.');
      return;
    }
    setRedeeming(true);
    try {
      const res = await kudulaApi.redeemInstitutionalVoucher(cleaned);
      setVoucherSuccess(res.data);
      setVoucherCode('');
      await Promise.all([
        refreshBillingStatus().catch(() => undefined),
        refreshInstitutionalAccess().catch(() => undefined),
      ]);
    } catch (err) {
      setVoucherError(
        getApiErrorDetail(err, 'Não foi possível resgatar este voucher institucional.'),
      );
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <section
      className={`rounded-2xl border ${
        urlDetectedInvite
          ? 'border-[var(--color-action-primary)]'
          : 'border-[var(--color-border-default)]'
      } bg-[var(--color-bg-surface)] ${compact ? 'p-4' : 'p-5'} shadow-xs`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              Acesso Universitário &amp; Vouchers Institucionais
            </h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              Entre numa turma com código da universidade ou active um voucher pré-pago (sem dívida).
            </p>
          </div>
        </div>
        {hasInstitutionalAccess && (
          <button
            type="button"
            onClick={() => navigate('institutional')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
          >
            <span>Abrir Painel Institucional</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Form 1: Entrar numa Turma / Organização */}
        <form
          onSubmit={handleJoinSubmit}
          className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
            <KeyRound className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>Entrar numa Turma / Organização</span>
          </div>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {urlDetectedInvite
              ? 'Código de convite detectado no link! Clique em "Entrar na Turma" para confirmar a inscrição.'
              : 'Introduza o código fornecido pelo seu docente ou faculdade (ex.: UAN-FIN-2027).'}
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Ex.: UAN-FIN-2027"
              maxLength={40}
              className="h-9 flex-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 font-mono text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={joining || joinCode.trim().length < 4}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {joining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Entrar na Turma</span>
            </button>
          </div>

          {joinError && (
            <p role="alert" className="text-[11px] font-medium text-[var(--color-status-error)]">
              {joinError}
            </p>
          )}
          {joinSuccess && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-700 dark:text-emerald-300 space-y-1.5">
              <p className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{joinSuccess.message}</span>
              </p>
              <button
                type="button"
                onClick={() => navigate('institutional')}
                className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
              >
                <span>Aceder a {joinSuccess.departmentName}</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          )}
        </form>

        {/* Form 2: Resgatar Voucher Institucional */}
        <form
          onSubmit={handleRedeemVoucher}
          className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
            <Ticket className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>Resgatar Voucher Institucional</span>
          </div>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            Active imediatamente um passe pré-pago da sua universidade (sem renovação automática nem
            dívida).
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={voucherCode}
              onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
              placeholder="Ex.: UAN-FIN-2027-TURMA"
              maxLength={40}
              className="h-9 flex-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 font-mono text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={redeeming || voucherCode.trim().length < 4}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {redeeming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Resgatar Voucher</span>
            </button>
          </div>

          {voucherError && (
            <p role="alert" className="text-[11px] font-medium text-[var(--color-status-error)]">
              {voucherError}
            </p>
          )}
          {voucherSuccess && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-700 dark:text-emerald-300 space-y-1">
              <p className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {PLAN_LABELS[voucherSuccess.planTier]} activo ({voucherSuccess.durationDays} dias)
                </span>
              </p>
              <p>
                Instituição: {voucherSuccess.organizationName} · Válido até{' '}
                {formatReportShortDate(voucherSuccess.planExpiresAt)} (pré-pago sem dívida).
              </p>
            </div>
          )}
        </form>
      </div>
    </section>
  );
}

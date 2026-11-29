import React from 'react';
import { ReceiptText } from 'lucide-react';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

export function PaymentHistoryPanel() {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  return (
    <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 sm:p-8 space-y-5">
      <div className="flex items-start gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
          <ReceiptText className="h-5 w-5" />
        </div>
        <div className="space-y-1.5 max-w-2xl">
          <h3 className="text-base font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Histórico de pagamentos',
              en: 'Payment history',
              fr: 'Historique des paiements',
            })}
          </h3>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: 'Ainda não existem pagamentos ou facturas registadas nesta conta. Os pagamentos e planos pagos estarão disponíveis numa próxima fase — nesta etapa inicial, a tua utilização da Kudula é gratuita e sem cobranças.',
              ptPT: 'Ainda não existem pagamentos ou faturas registadas nesta conta. Os pagamentos e planos pagos estarão disponíveis numa próxima fase — nesta etapa inicial, a tua utilização da Kudula é gratuita e sem cobranças.',
              en: 'There are no payments or invoices recorded on this account yet. Paid plans and billing will be enabled in a future phase — during this early-access stage, your use of Kudula is free with no charges.',
              fr: 'Aucun paiement ni facture n’est enregistré sur ce compte pour le moment. Les plans payants et la facturation seront activés ultérieurement — durant cette phase initiale, votre utilisation de Kudula est gratuite.',
            })}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {L({ pt: 'Transacções registadas', ptPT: 'Transações registadas', en: 'Recorded transactions', fr: 'Transactions enregistrées' })}
          </p>
          <p className="mt-1 font-semibold text-[var(--color-text-primary)] tabular-nums">0</p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {L({ pt: 'Estado de facturação', ptPT: 'Estado de faturação', en: 'Billing status', fr: 'Statut de facturation' })}
          </p>
          <p className="mt-1 font-semibold text-[var(--color-text-primary)]">
            {L({
              pt: 'Não activa (acesso gratuito)',
              ptPT: 'Não ativa (acesso gratuito)',
              en: 'Inactive (free access)',
              fr: 'Inactif (accès gratuit)',
            })}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {L({ pt: 'Comprovativos e facturas', ptPT: 'Comprovativos e faturas', en: 'Receipts & invoices', fr: 'Reçus et factures' })}
          </p>
          <p className="mt-1 text-[var(--color-text-secondary)]">
            {L({
              pt: 'Disponíveis quando a facturação for lançada',
              en: 'Available once billing launches',
              fr: 'Disponibles dès le lancement de la facturation',
            })}
          </p>
        </div>
      </div>
    </section>
  );
}

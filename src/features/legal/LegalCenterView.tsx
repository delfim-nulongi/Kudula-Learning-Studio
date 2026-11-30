import React, { useEffect } from 'react';
import {
  ArrowLeft,
  Cookie,
  Copyright,
  FileText,
  Globe,
  Printer,
  Scale,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  getLegalDocuments,
  getLegalUiLabels,
  LEGAL_DOC_IDS,
} from '@/src/features/legal/legalContent';
import { useApp } from '@/src/stores/appContext';
import type { AppLocale, LegalDocumentId } from '@/src/types/contracts';

const DOC_ICONS: Record<LegalDocumentId, React.ComponentType<{ className?: string }>> = {
  terms: FileText,
  privacy: Shield,
  copyright: Copyright,
  cookies: Cookie,
  minors: ShieldCheck,
};

const LOCALE_OPTIONS: Array<{ id: AppLocale; label: string }> = [
  { id: 'pt-AO', label: 'PT-AO' },
  { id: 'pt-PT', label: 'PT-PT' },
  { id: 'en-US', label: 'EN' },
  { id: 'fr-FR', label: 'FR' },
];

export function LegalCenterView() {
  const { activeLegalDoc, openLegalDocument, closeLegalDocument, locale, setLocale } = useApp();

  useEffect(() => {
    if (!activeLegalDoc) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeLegalDocument();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeLegalDoc, closeLegalDocument]);

  if (!activeLegalDoc) return null;

  const ui = getLegalUiLabels(locale);
  const docs = getLegalDocuments(locale);
  const doc = docs[activeLegalDoc] ?? docs.terms;
  const ActiveIcon = DOC_ICONS[doc.id];

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={doc.title}
    >
      {/* Top Legal Bar */}
      <header className="shrink-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-4 sm:px-6 py-3.5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={closeLegalDocument}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-elevated)] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{ui.backToAppLabel}</span>
            </button>
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand-primary-subtle)] text-[var(--color-brand-primary)]">
                <Scale className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[var(--color-text-primary)]">
                  {ui.centerTitle}
                </p>
                <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                  {ui.centerSubtitle}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Switcher */}
            <div className="inline-flex items-center rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-0.5">
              <Globe className="mx-1.5 h-3.5 w-3.5 text-[var(--color-text-muted)]" />
              {LOCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void setLocale(opt.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    locale === opt.id
                      ? 'bg-[var(--color-brand-primary)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{ui.printLabel}</span>
            </button>

            <button
              type="button"
              onClick={closeLegalDocument}
              aria-label={ui.closeLabel}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)] hover:text-[var(--color-text-primary)] transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 sm:px-6 py-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Document Switcher Sidebar */}
          <aside className="space-y-4">
            <nav aria-label={ui.centerTitle} className="space-y-1.5">
              {LEGAL_DOC_IDS.map((docId) => {
                const item = docs[docId];
                const Icon = DOC_ICONS[docId];
                const active = docId === doc.id;
                return (
                  <a
                    key={docId}
                    href={`/legal/${docId}`}
                    onClick={(e) => {
                      e.preventDefault();
                      openLegalDocument(docId);
                    }}
                    className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-all ${
                      active
                        ? 'border-[var(--color-brand-primary)] bg-[var(--color-brand-primary-subtle)] text-[var(--color-brand-primary)] shadow-xs'
                        : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.shortTitle}</span>
                  </a>
                );
              })}
            </nav>

            {/* Section Anchor TOC */}
            <div className="hidden lg:block rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                {ui.tocHeading}
              </p>
              <ul className="mt-2.5 space-y-1.5">
                {doc.sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#legal-sec-${section.id}`}
                      className="block text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-brand-primary)] transition-colors leading-snug"
                    >
                      {section.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Legal Contact Box */}
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {ui.contactHeading}
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                {ui.contactBody}
              </p>
            </div>
          </aside>

          {/* Document Body */}
          <article className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6 sm:p-8 shadow-xs">
            <div className="border-b border-[var(--color-border-subtle)] pb-6">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-brand-primary-subtle)] px-2.5 py-1 text-[var(--color-brand-primary)]">
                  <ActiveIcon className="h-3.5 w-3.5" />
                  {ui.versionLabel} {doc.version}
                </span>
                <span className="text-[var(--color-text-muted)]">
                  {ui.effectiveLabel}: {doc.effectiveDate}
                </span>
              </div>

              <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text-primary)]">
                {doc.title}
              </h1>
              <p className="mt-2 text-sm text-[var(--color-text-secondary)] leading-relaxed">
                {doc.subtitle}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {doc.jurisdictions.map((jur) => (
                  <span
                    key={jur}
                    className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)]"
                  >
                    {jur}
                  </span>
                ))}
              </div>

              <div className="mt-5 rounded-xl border border-[var(--color-brand-primary)]/25 bg-[var(--color-brand-primary-subtle)]/60 p-4">
                <p className="text-xs sm:text-sm font-medium leading-relaxed text-[var(--color-text-primary)]">
                  {doc.summaryCallout}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-7">
              {doc.sections.map((section) => (
                <section
                  key={section.id}
                  id={`legal-sec-${section.id}`}
                  className="scroll-mt-6 space-y-3"
                >
                  <h2 className="text-base sm:text-lg font-bold text-[var(--color-text-primary)]">
                    {section.heading}
                  </h2>
                  {section.paragraphs.map((paragraph, idx) => (
                    <p
                      key={idx}
                      className="text-sm leading-relaxed text-[var(--color-text-secondary)]"
                    >
                      {paragraph}
                    </p>
                  ))}
                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--color-text-secondary)]">
                      {section.bullets.map((bullet, idx) => (
                        <li key={idx}>{bullet}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}

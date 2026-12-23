import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Info,
  Loader2,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
  UserCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ENABLE_BASIC_EDUCATION } from '@/src/config/features';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { formatRelativeTime, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { WaitlistEntry, WaitlistProfileId } from '@/src/types/contracts';
import { getWaitlistProfileConfigs } from './landingData';
import { RevealSection } from './LandingMotion';

const PROFILE_ICON: Record<WaitlistProfileId, React.ComponentType<{ className?: string }>> = {
  estudante: BookOpen,
  universitario: GraduationCap,
  profissional: Briefcase,
  autodidata: Sparkles,
};

export function WaitlistPrioritySection() {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  const profileConfigs = useMemo(() => getWaitlistProfileConfigs(locale), [locale]);

  const visibleProfileIds = useMemo<WaitlistProfileId[]>(
    () =>
      (Object.keys(profileConfigs) as WaitlistProfileId[]).filter(
        (key) => ENABLE_BASIC_EDUCATION || key !== 'estudante',
      ),
    [profileConfigs],
  );

  const [profile, setProfile] = useState<WaitlistProfileId>(
    ENABLE_BASIC_EDUCATION ? 'estudante' : 'universitario',
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedEntry, setConfirmedEntry] = useState<WaitlistEntry | null>(null);
  const [recentEntries, setRecentEntries] = useState<WaitlistEntry[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  const activeConfig = profileConfigs[profile];

  useEffect(() => {
    let cancelled = false;
    kudulaApi
      .getWaitlistRecent()
      .then((res) => {
        if (!cancelled) setRecentEntries(res.data.entries);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingRecent(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      setErrorMsg(
        L({
          pt: 'Introduza o seu nome completo (mínimo 2 caracteres).',
          en: 'Please enter your full name (at least 2 characters).',
          fr: 'Veuillez saisir votre nom complet (minimum 2 caractères).',
        }),
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg(
        L({
          pt: 'Introduza um endereço de e-mail válido.',
          en: 'Please enter a valid email address.',
          fr: 'Veuillez saisir une adresse e-mail valide.',
        }),
      );
      return;
    }
    const digitsOnly = trimmedPhone.replace(/\D/g, '');
    if (digitsOnly.length < 9) {
      setErrorMsg(
        L({
          pt: 'Introduza um número de telemóvel/WhatsApp válido (ex: +244 923 000 000).',
          en: 'Please enter a valid phone/WhatsApp number (e.g., +244 923 000 000).',
          fr: 'Veuillez saisir un numéro de téléphone/WhatsApp valide (ex : +244 923 000 000).',
        }),
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await kudulaApi.joinWaitlist({
        profile,
        name: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone,
      });
      setConfirmedEntry(res.data.entry);
      setRecentEntries(res.data.recentEntries);
      setName('');
      setEmail('');
      setPhone('');
    } catch (err) {
      setErrorMsg(
        err instanceof KudulaApiError
          ? err.problem.detail || err.problem.title
          : L({
              pt: 'Não foi possível registar o pedido neste momento. Tente novamente.',
              en: 'Could not register your request right now. Please try again.',
              fr: 'Impossible d’enregistrer votre demande pour le moment. Veuillez réessayer.',
            }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="acesso-prioritario"
      className="w-full bg-[var(--color-bg-canvas)] py-16 lg:py-24 border-t border-[var(--color-border-default)]"
    >
      <div className="mx-auto w-full max-w-7xl px-6 sm:px-8">
        <RevealSection className="max-w-3xl mb-12">
          <p className="font-mono text-xs font-semibold tracking-wide text-[var(--color-action-primary)]">
            {L({
              pt: 'Cohort Beta Luanda & Talatona',
              en: 'Luanda & Talatona Beta Cohort',
              fr: 'Cohorte Bêta Luanda & Talatona',
            })}
          </p>
          <h2 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--color-text-primary)] text-balance">
            {L({
              pt: 'Garanta o seu Acesso Prioritário à Kudula Workspace',
              en: 'Secure Your Priority Access to Kudula Workspace',
              fr: 'Réservez Votre Accès Prioritaire à Kudula Workspace',
            })}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: 'Abertura gradual de 50 vagas semanais a partir de Luanda. Membros fundadores recebem acesso prioritário às novas capacidades de estudo e ao acompanhamento da equipa Kudula.',
              en: 'Gradual rollout of 50 weekly spots starting from Luanda. Founding members receive priority access to new learning capabilities and direct support from the Kudula team.',
              fr: 'Ouverture progressive de 50 places par semaine depuis Luanda. Les membres fondateurs bénéficient d’un accès prioritaire aux nouvelles fonctionnalités et à l’équipe Kudula.',
            })}
          </p>
        </RevealSection>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Dynamic Profile Waitlist Form */}
          <RevealSection className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 sm:p-8 flex flex-col gap-5"
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Qual é o seu perfil de utilização principal?',
                      en: 'What is your primary user profile?',
                      fr: 'Quel est votre profil d’utilisation principal ?',
                    })}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--color-action-primary)] tabular-nums">
                    {L({
                      pt: `${visibleProfileIds.length} perfis disponíveis`,
                      en: `${visibleProfileIds.length} profiles available`,
                      fr: `${visibleProfileIds.length} profils disponibles`,
                    })}
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label={L({ pt: 'Perfil de utilização', en: 'User profile', fr: 'Profil utilisateur' })}
                  className={`grid gap-2 ${
                    visibleProfileIds.length === 3
                      ? 'grid-cols-1 sm:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  {visibleProfileIds.map((key) => {
                    const cfg = profileConfigs[key];
                    const Icon = PROFILE_ICON[key];
                    const active = profile === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          setProfile(key);
                          setErrorMsg(null);
                        }}
                        className={`relative flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'text-white'
                            : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-container)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="waitlist-profile-active"
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-0 rounded-xl bg-[var(--color-bg-navy)] dark:bg-[var(--color-action-primary)]"
                          />
                        )}
                        <Icon
                          className={`relative z-10 h-3.5 w-3.5 shrink-0 ${
                            active
                              ? 'text-[#39B8FD] dark:text-[#001E2F]'
                              : 'text-[var(--color-text-muted)]'
                          }`}
                        />
                        <span
                          className={`relative z-10 truncate ${
                            active ? 'text-white dark:text-[#001E2F]' : ''
                          }`}
                        >
                          {cfg.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--color-text-primary)]">
                  <span>{activeConfig.badge}</span>
                  <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
                    {activeConfig.speed}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Vagas dedicadas para equipas Corporativas e Institucionais abrirão na fase seguinte.',
                    en: 'Dedicated cohorts for Corporate and Institutional teams will open in the next phase.',
                    fr: 'Des places dédiées aux équipes Entreprise et Institutionnelles ouvriront à la phase suivante.',
                  })}
                </p>
              </div>

              {/* Field 1: Full Name */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="waitlist-name"
                  className="text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  {L({ pt: 'Nome Completo', en: 'Full Name', fr: 'Nom Complet' })}
                </label>
                <div className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 focus-within:border-[var(--color-action-primary)] transition-colors">
                  <User className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
                  <input
                    id="waitlist-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={activeConfig.namePlaceholder}
                    className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
                  />
                </div>
              </div>

              {/* Field 2: Email */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="waitlist-email"
                  className="text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  {activeConfig.emailLabel}
                </label>
                <div className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 focus-within:border-[var(--color-action-primary)] transition-colors">
                  <Mail className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
                  <input
                    id="waitlist-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={activeConfig.emailPlaceholder}
                    className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
                  />
                </div>
                <p className="flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                  <span>{activeConfig.perkHint}</span>
                </p>
              </div>

              {/* Field 3: Phone */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="waitlist-phone"
                  className="text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  {L({
                    pt: 'WhatsApp / Telemóvel (+244)',
                    en: 'WhatsApp / Mobile Phone (+244)',
                    fr: 'WhatsApp / Téléphone mobile (+244)',
                  })}
                </label>
                <div className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 focus-within:border-[var(--color-action-primary)] transition-colors">
                  <Smartphone className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" />
                  <input
                    id="waitlist-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+244 923 000 000"
                    className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
                  />
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-status-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--color-status-error)]"
                >
                  {errorMsg}
                </div>
              )}

              {confirmedEntry && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-[var(--color-status-success)]/30 bg-[var(--color-status-success)]/10 px-4 py-3 text-xs text-[var(--color-text-primary)]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-status-success)]" />
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      {L({
                        pt: `Registo confirmado para ${confirmedEntry.name} — Vaga #${confirmedEntry.queueNumber}`,
                        en: `Registration confirmed for ${confirmedEntry.name} — Spot #${confirmedEntry.queueNumber}`,
                        fr: `Inscription confirmée pour ${confirmedEntry.name} — Place #${confirmedEntry.queueNumber}`,
                      })}
                    </p>
                    <p className="text-[var(--color-text-secondary)]">
                      {L({
                        pt: `A sua pré-inscrição (${confirmedEntry.affiliationLabel}) foi guardada com prioridade no Cohort Beta Luanda.`,
                        en: `Your pre-registration (${confirmedEntry.affiliationLabel}) has been saved with priority in the Luanda Beta Cohort.`,
                        fr: `Votre pré-inscription (${confirmedEntry.affiliationLabel}) a été enregistrée en priorité dans la Cohorte Bêta Luanda.`,
                      })}
                    </p>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-bg-navy)] dark:bg-[var(--color-action-primary)] px-6 py-3.5 text-sm font-semibold text-white dark:text-[#001E2F] hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserCheck className="h-4 w-4 text-[#39B8FD] dark:text-[#001E2F]" />
                )}
                <span>
                  {submitting
                    ? L({
                        pt: 'A confirmar lugar na fila...',
                        en: 'Confirming your queue spot...',
                        fr: 'Confirmation de votre place...',
                      })
                    : activeConfig.btnText}
                </span>
              </button>
            </form>
          </RevealSection>

          {/* Right: Recent Registrations & Sovereignty Guarantee */}
          <RevealSection delay={0.08} className="lg:col-span-5 flex flex-col gap-5">
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-[var(--color-border-default)] pb-3">
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Inscrições Recentes no Cohort',
                    en: 'Recent Cohort Registrations',
                    fr: 'Inscriptions Récentes à la Cohorte',
                  })}
                </h3>
                <span className="font-mono text-[11px] font-medium text-[var(--color-action-primary)]">
                  {L({ pt: 'Actualizado', en: 'Updated', fr: 'À jour' })}
                </span>
              </div>

              {loadingRecent ? (
                <div className="flex items-center gap-2 py-6 text-xs text-[var(--color-text-muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {L({
                      pt: 'A carregar inscrições recentes...',
                      en: 'Loading recent registrations...',
                      fr: 'Chargement des inscriptions récentes...',
                    })}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {recentEntries.slice(0, 4).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-subtle)] px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-container)] font-mono text-xs font-bold text-[var(--color-action-primary)]">
                          {entry.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                            {entry.name}
                          </p>
                          <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                            {entry.affiliationLabel}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-xs font-semibold tabular-nums text-[var(--color-action-primary)]">
                          {L({ pt: 'Vaga', en: 'Spot', fr: 'Place' })} #{entry.queueNumber}
                        </p>
                        <p className="text-[10px] text-[var(--color-text-muted)]">
                          {formatRelativeTime(locale, entry.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-[var(--color-action-primary)]">
                <ShieldCheck className="h-5 w-5 shrink-0" />
                <h4 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Garantia de Privacidade e Soberania de Dados',
                    en: 'Privacy & Data Sovereignty Guarantee',
                    fr: 'Garantie de Confidentialité et Souveraineté des Données',
                  })}
                </h4>
              </div>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Todos os documentos e registos permanecem estritamente privados sob controlo do utilizador, em conformidade com a Lei de Protecção de Dados de Angola (APD Lei n.º 22/11). Sem custos ocultos e sem fidelização.',
                  en: 'All documents and records remain strictly private under your control, in compliance with Angola’s Data Protection Law (APD Law No. 22/11). No hidden fees and no lock-in.',
                  fr: 'Tous vos documents et données restent strictement privés sous votre contrôle, conformément à la Loi sur la Protection des Données d’Angola (APD Loi n° 22/11). Sans frais cachés ni engagement.',
                })}
              </p>
            </div>
          </RevealSection>
        </div>
      </div>
    </section>
  );
}

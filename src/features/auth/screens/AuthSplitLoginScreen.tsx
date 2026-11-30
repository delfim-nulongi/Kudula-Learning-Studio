import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { ErrorState } from '@/src/components/ui/States';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { ProblemDetails } from '@/src/types/contracts';
import { AuthSplitShell } from '../components/AuthSplitShell';

interface AuthSplitLoginScreenProps {
  onGoRegister: () => void;
  onGoRecovery: (prefillIdentifier?: string) => void;
}

/**
 * SCR-02 / SCR-162 — Split Authentication (Login & Registration Access)
 */
export function AuthSplitLoginScreen({
  onGoRegister,
  onGoRecovery,
}: AuthSplitLoginScreenProps) {
  const { locale, adoptAuthSession, signInFoundation, pushToast } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);
    setSubmitting(true);
    try {
      const res = await kudulaApi.loginWithPassword({
        identifier: identifier.trim(),
        password,
        rememberDevice,
      });
      await adoptAuthSession(res.data);
      const userLocale = res.data.user.preferences?.locale ?? locale;
      pushToast({
        tone: 'success',
        title: pickLocale(userLocale, {
          pt: `Bem-vindo de volta, ${res.data.user.name}`,
          en: `Welcome back, ${res.data.user.name}`,
          fr: `Bon retour, ${res.data.user.name}`,
        }),
        description: pickLocale(userLocale, {
          pt: 'Sessão iniciada com segurança no seu workspace Kudula.',
          en: 'Signed in securely to your Kudula workspace.',
          fr: 'Connexion sécurisée établie dans votre espace Kudula.',
        }),
      });
    } catch (err) {
      if (err instanceof KudulaApiError) {
        setProblem(err.problem);
      } else {
        pushToast({
          tone: 'error',
          title: L({
            pt: 'Falha ao iniciar sessão',
            en: 'Sign-in failed',
            fr: 'Échec de connexion',
          }),
          description: L({
            pt: 'Não foi possível contactar o servidor de autenticação.',
            en: 'Could not reach the authentication server.',
            fr: "Impossible de contacter le serveur d'authentification.",
          }),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoAccess = async () => {
    setDemoBusy(true);
    setProblem(null);
    try {
      await signInFoundation();
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Sessão de exploração iniciada',
          en: 'Exploration session started',
          fr: "Session d'exploration démarrée",
        }),
        description: L({
          pt: 'Pode criar uma conta definitiva a qualquer momento após terminar sessão.',
          en: 'You can create a permanent account at any time after signing out.',
          fr: 'Vous pouvez créer un compte permanent à tout moment après déconnexion.',
        }),
      });
    } catch (err) {
      if (err instanceof KudulaApiError) setProblem(err.problem);
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <AuthSplitShell
      ratio="equal"
      screenCode={L({
        pt: 'SCR-02 · Autenticação Dividida',
        en: 'SCR-02 · Split Authentication',
        fr: 'SCR-02 · Authentification',
      })}
      leftHeaderBadge={L({
        pt: 'Plataforma de Aprendizagem',
        en: 'Learning Platform',
        fr: "Plateforme d'Apprentissage",
      })}
      leftContent={
        <div className="max-w-lg space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3 py-1 font-mono text-[11px] text-[#BAE6FD]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>
              {L({
                pt: 'Ecossistema Multi-Institucional de Aprendizagem',
                en: 'Multi-Institutional Learning Ecosystem',
                fr: "Écosystème d'Apprentissage Multi-Institutionnel",
              })}
            </span>
          </span>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.15]">
              {L({
                pt: 'Aprende com rigor. ',
                en: 'Learn with rigor. ',
                fr: 'Apprenez avec rigueur. ',
              })}
              <span className="bg-gradient-to-r from-white via-[#BAE6FD] to-[#38BDF8] bg-clip-text text-transparent">
                {L({
                  pt: 'Constrói o teu futuro.',
                  en: 'Build your future.',
                  fr: 'Construisez votre avenir.',
                })}
              </span>
            </h1>
            <p className="text-sm sm:text-base leading-relaxed text-[#CBD5E1]">
              {L({
                pt: 'O espaço de trabalho onde estudantes universitários, formandos de academias técnicas, profissionais e autodidatas organizam fontes, consolidam competências e estudam com o apoio do Tutor Kudu.',
                en: 'The workspace where university students, technical academy trainees, professionals, and self-learners organize sources, build mastery, and study with Tutor Kudu.',
                fr: "L'espace de travail où étudiants universitaires, stagiaires d'académies techniques, professionnels et autodidactes organisent leurs sources, consolident leurs compétences et étudient avec le Tuteur Kudu.",
              })}
            </p>
          </div>

          {/* Grounded Editorial Quote Card */}
          <div className="rounded-xl border border-white/10 bg-[#1B263B]/80 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0284C7]/25 font-display text-sm font-bold text-[#BAE6FD] ring-1 ring-[#38BDF8]/30">
                CS
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-white">Cláudia Silva</p>
                  <span className="rounded bg-[#38BDF8]/15 px-2 py-0.5 font-mono text-[10px] font-medium text-[#BAE6FD]">
                    ISPTEC · Luanda
                  </span>
                </div>
                <p className="text-xs text-[#94A3B8]">
                  {L({
                    pt: 'Estudante de Engenharia · Percurso Académico & Técnico',
                    en: 'Engineering Student · Academic & Technical Track',
                    fr: 'Étudiante en Ingénierie · Parcours Académique & Technique',
                  })}
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed italic text-[#E2E8F0]">
              {L({
                pt: '“Reunir os meus PDFs, apontamentos de aulas e revisão orientada num único workspace trouxe clareza ao meu estudo diário e à preparação de projectos.”',
                en: '“Bringing my PDFs, lecture notes, and guided review into a single workspace brought real clarity to my daily study and project preparation.”',
                fr: '« Réunir mes PDF, mes notes de cours et ma révision guidée dans un seul espace de travail a apporté une vraie clarté à mes études quotidiennes et à la préparation de mes projets. »',
              })}
            </p>
          </div>
        </div>
      }
      leftFooter={
        <div className="space-y-3 border-t border-white/10 pt-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#94A3B8]">
            {L({
              pt: 'Aberto a todo o ecossistema de conhecimento',
              en: 'Open to the entire knowledge ecosystem',
              fr: 'Ouvert à tout l’écosystème du savoir',
            })}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#E2E8F0]">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/8 px-2.5 py-1">
              <GraduationCap className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>{L({ pt: 'Universidades', en: 'Universities', fr: 'Universités' })}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/8 px-2.5 py-1">
              <Building2 className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>
                {L({
                  pt: 'Academias Técnicas',
                  en: 'Technical Academies',
                  fr: 'Académies Techniques',
                })}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/8 px-2.5 py-1">
              <Users className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>
                {L({
                  pt: 'Comunidade Autodidata',
                  en: 'Self-Learner Community',
                  fr: 'Communauté Autodidacte',
                })}
              </span>
            </span>
          </div>
        </div>
      }
      rightContent={
        <div className="mx-auto w-full max-w-md space-y-6">
          {/* Portal Header & Segmented Switcher (SCR-02 <-> SCR-03) */}
          <div className="space-y-2">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              {L({
                pt: 'Portal de Conhecimento',
                en: 'Knowledge Portal',
                fr: 'Portail de Connaissances',
              })}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              {L({
                pt: 'Insere as tuas credenciais de estudante, formando, profissional ou autodidata para aceder ao teu workspace.',
                en: 'Enter your student, trainee, professional, or self-learner credentials to access your workspace.',
                fr: 'Saisissez vos identifiants étudiant, stagiaire, professionnel ou autodidacte pour accéder à votre espace de travail.',
              })}
            </p>

            {/* Segmented Tab Switcher */}
            <div
              role="tablist"
              aria-label={L({ pt: 'Modo de acesso', en: 'Access mode', fr: "Mode d'accès" })}
              className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-1"
            >
              <button
                role="tab"
                aria-selected="true"
                type="button"
                className="flex items-center justify-center gap-2 rounded-lg bg-[var(--color-bg-surface)] py-2.5 text-sm font-semibold text-[var(--color-text-primary)] shadow-xs cursor-pointer"
              >
                <LogIn className="h-4 w-4 text-[var(--color-action-primary)]" />
                <span>{L({ pt: 'Entrar na Conta', en: 'Sign In', fr: 'Se Connecter' })}</span>
              </button>
              <button
                role="tab"
                aria-selected="false"
                type="button"
                onClick={onGoRegister}
                className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                <span>
                  {L({ pt: 'Criar Nova Conta', en: 'Create Account', fr: 'Créer un Compte' })}
                </span>
              </button>
            </div>
          </div>

          {problem && <ErrorState problem={problem} />}

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-identifier"
                  className="text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {L({
                    pt: 'E-mail ou Telemóvel',
                    en: 'Email or Phone',
                    fr: 'E-mail ou Téléphone',
                  })}
                </label>
                <span className="font-mono text-[11px] text-[var(--color-accent-cyan)]">
                  {L({
                    pt: 'Multi-domínio ou +244',
                    en: 'Multi-domain or +244',
                    fr: 'Multi-domaine ou +244',
                  })}
                </span>
              </div>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={L({
                    pt: 'ex: nome@isptec.co.ao, gmail.com ou +244 923...',
                    en: 'e.g. name@isptec.co.ao, gmail.com or +244 923...',
                    fr: 'ex. : nom@isptec.co.ao, gmail.com ou +244 923...',
                  })}
                  className="h-11 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-10 pr-4 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {L({ pt: 'Palavra-passe', en: 'Password', fr: 'Mot de passe' })}
                </label>
                <button
                  type="button"
                  onClick={() => onGoRecovery(identifier.trim())}
                  className="text-xs font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
                >
                  {L({
                    pt: 'Esqueci a palavra-passe?',
                    en: 'Forgot password?',
                    fr: 'Mot de passe oublié ?',
                  })}
                </button>
              </div>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="h-11 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-10 pr-11 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={
                    showPassword
                      ? L({ pt: 'Ocultar palavra-passe', en: 'Hide password', fr: 'Masquer le mot de passe' })
                      : L({ pt: 'Mostrar palavra-passe', en: 'Show password', fr: 'Afficher le mot de passe' })
                  }
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Remember device + Security tooltip */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-2.5 text-xs text-[var(--color-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberDevice}
                  onChange={(e) => setRememberDevice(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--color-border-strong)] accent-[var(--color-action-primary)]"
                />
                <span>
                  {L({
                    pt: 'Manter sessão iniciada neste dispositivo',
                    en: 'Keep me signed in on this device',
                    fr: 'Rester connecté sur cet appareil',
                  })}
                </span>
              </label>
              <div className="group relative">
                <button
                  type="button"
                  aria-label={L({
                    pt: 'Aviso sobre dispositivos partilhados',
                    en: 'Shared device notice',
                    fr: 'Avertissement appareil partagé',
                  })}
                  className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-action-primary)]"
                >
                  <Info className="h-4 w-4" />
                </button>
                <div className="pointer-events-none absolute bottom-full right-0 z-30 mb-2 hidden w-64 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-2.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)] shadow-lg group-hover:block group-focus-within:block">
                  {L({
                    pt: 'Desactive esta opção se estiver num laboratório partilhado ou computador público.',
                    en: 'Uncheck this option if you are on a shared lab or public computer.',
                    fr: 'Décochez cette option si vous utilisez un ordinateur partagé ou public.',
                  })}
                </div>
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
                pt: 'Entrar no Workspace',
                en: 'Enter Workspace',
                fr: "Entrer dans l'Espace de Travail",
              })}
            </Button>
          </form>

          {/* Clean Divider & Secondary Options */}
          <div className="relative flex items-center justify-center py-1">
            <div className="h-px w-full bg-[var(--color-border-default)]" />
            <span className="absolute bg-[var(--color-bg-canvas)] px-3 font-mono text-[11px] uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({ pt: 'ou continuar', en: 'or continue', fr: 'ou continuer' })}
            </span>
          </div>

          <div className="space-y-2.5">
            {!import.meta.env.PROD && (
              <Button
                type="button"
                variant="secondary"
                size="md"
                loading={demoBusy}
                leftIcon={<Sparkles className="h-4 w-4 text-[var(--color-accent-cyan)]" />}
                onClick={handleDemoAccess}
                className="w-full"
              >
                {L({
                  pt: 'Explorar em modo demonstração (Sessão F0)',
                  en: 'Explore in demo mode (F0 Session)',
                  fr: 'Explorer en mode démo (Session F0)',
                })}
              </Button>
            )}
            <p className="text-center text-xs text-[var(--color-text-secondary)]">
              {L({ pt: 'Ainda não tens conta?', en: "Don't have an account yet?", fr: 'Pas encore de compte ?' })}{' '}
              <button
                type="button"
                onClick={onGoRegister}
                className="font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
              >
                {L({
                  pt: 'Criar Conta Multi-Institucional',
                  en: 'Create Multi-Institutional Account',
                  fr: 'Créer un Compte Multi-Institutionnel',
                })}
              </button>
            </p>
          </div>
        </div>
      }
    />
  );
}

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
import { useApp } from '@/src/stores/appContext';
import type { ProblemDetails } from '@/src/types/contracts';
import { AuthSplitShell } from '../components/AuthSplitShell';

interface AuthSplitLoginScreenProps {
  onGoRegister: () => void;
  onGoRecovery: (prefillIdentifier?: string) => void;
}

/**
 * SCR-02 / SCR-162 — Autenticação Dividida (Login e Acesso ao Cadastro)
 * Referência visual: painel institucional escuro à esquerda (50%) + formulário claro/adaptável à direita (50%).
 */
export function AuthSplitLoginScreen({
  onGoRegister,
  onGoRecovery,
}: AuthSplitLoginScreenProps) {
  const { adoptAuthSession, signInFoundation, pushToast } = useApp();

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
      pushToast({
        tone: 'success',
        title: `Bem-vindo de volta, ${res.data.user.name}`,
        description: 'Sessão iniciada com segurança no seu workspace Kudula.',
      });
    } catch (err) {
      if (err instanceof KudulaApiError) {
        setProblem(err.problem);
      } else {
        pushToast({
          tone: 'error',
          title: 'Falha ao iniciar sessão',
          description: 'Não foi possível contactar o servidor de autenticação.',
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
        title: 'Sessão de exploração iniciada',
        description: 'Pode criar uma conta definitiva a qualquer momento após terminar sessão.',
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
      screenCode="SCR-02 · Autenticação Dividida"
      leftHeaderBadge="Plataforma de Aprendizagem"
      leftContent={
        <div className="max-w-lg space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3 py-1 font-mono text-[11px] text-[#BAE6FD]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>Ecossistema Multi-Institucional de Aprendizagem</span>
          </span>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.15]">
              Aprende com rigor.{' '}
              <span className="bg-gradient-to-r from-white via-[#BAE6FD] to-[#38BDF8] bg-clip-text text-transparent">
                Constrói o teu futuro.
              </span>
            </h1>
            <p className="text-sm sm:text-base leading-relaxed text-[#CBD5E1]">
              O espaço de trabalho onde estudantes universitários, formandos de academias técnicas,
              profissionais e autodidatas organizam fontes, consolidam competências e estudam com o
              apoio do Tutor Kudu.
            </p>
          </div>

          {/* Grounded Editorial Quote Card (Design System v2.0 — no fabricated metrics) */}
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
                  Estudante de Engenharia · Percurso Académico & Técnico
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed italic text-[#E2E8F0]">
              “Reunir os meus PDFs, apontamentos de aulas e revisão orientada num único workspace
              trouxe clareza ao meu estudo diário e à preparação de projectos.”
            </p>
          </div>
        </div>
      }
      leftFooter={
        <div className="space-y-3 border-t border-white/10 pt-5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#94A3B8]">
            Aberto a todo o ecossistema de conhecimento
          </p>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#E2E8F0]">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/8 px-2.5 py-1">
              <GraduationCap className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>Universidades</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/8 px-2.5 py-1">
              <Building2 className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>Academias Técnicas</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/8 px-2.5 py-1">
              <Users className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>Comunidade Autodidata</span>
            </span>
          </div>
        </div>
      }
      rightContent={
        <div className="mx-auto w-full max-w-md space-y-6">
          {/* Portal Header & Segmented Switcher (SCR-02 <-> SCR-03) */}
          <div className="space-y-2">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
              Portal de Conhecimento
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Insere as tuas credenciais de estudante, formando, profissional ou autodidata para
              aceder ao teu workspace.
            </p>

            {/* Segmented Tab Switcher */}
            <div
              role="tablist"
              aria-label="Modo de acesso"
              className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-1"
            >
              <button
                role="tab"
                aria-selected="true"
                type="button"
                className="flex items-center justify-center gap-2 rounded-lg bg-[var(--color-bg-surface)] py-2.5 text-sm font-semibold text-[var(--color-text-primary)] shadow-xs cursor-pointer"
              >
                <LogIn className="h-4 w-4 text-[var(--color-action-primary)]" />
                <span>Entrar na Conta</span>
              </button>
              <button
                role="tab"
                aria-selected="false"
                type="button"
                onClick={onGoRegister}
                className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                <span>Criar Nova Conta</span>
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
                  E-mail ou Telemóvel
                </label>
                <span className="font-mono text-[11px] text-[var(--color-accent-cyan)]">
                  Multi-domínio ou +244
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
                  placeholder="ex: nome@isptec.co.ao, gmail.com ou +244 923..."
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
                  Palavra-passe
                </label>
                <button
                  type="button"
                  onClick={() => onGoRecovery(identifier.trim())}
                  className="text-xs font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
                >
                  Esqueci a palavra-passe?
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
                  aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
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
                <span>Manter sessão iniciada neste dispositivo</span>
              </label>
              <div className="group relative">
                <button
                  type="button"
                  aria-label="Aviso sobre dispositivos partilhados"
                  className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-action-primary)]"
                >
                  <Info className="h-4 w-4" />
                </button>
                <div className="pointer-events-none absolute bottom-full right-0 z-30 mb-2 hidden w-64 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-2.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)] shadow-lg group-hover:block group-focus-within:block">
                  Desactive esta opção se estiver num laboratório partilhado ou computador público.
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
              Entrar no Workspace
            </Button>
          </form>

          {/* Clean Divider & Secondary Options */}
          <div className="relative flex items-center justify-center py-1">
            <div className="h-px w-full bg-[var(--color-border-default)]" />
            <span className="absolute bg-[var(--color-bg-canvas)] px-3 font-mono text-[11px] uppercase tracking-wider text-[var(--color-text-muted)]">
              ou continuar
            </span>
          </div>

          <div className="space-y-2.5">
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={demoBusy}
              leftIcon={<Sparkles className="h-4 w-4 text-[var(--color-accent-cyan)]" />}
              onClick={handleDemoAccess}
              className="w-full"
            >
              Explorar em modo demonstração (Sessão F0)
            </Button>
            <p className="text-center text-xs text-[var(--color-text-secondary)]">
              Ainda não tens conta?{' '}
              <button
                type="button"
                onClick={onGoRegister}
                className="font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
              >
                Criar Conta Multi-Institucional
              </button>
            </p>
          </div>
        </div>
      }
    />
  );
}

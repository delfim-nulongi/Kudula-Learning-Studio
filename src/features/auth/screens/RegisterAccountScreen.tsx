import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderKanban,
  GraduationCap,
  Lightbulb,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { ErrorState } from '@/src/components/ui/States';
import {
  buildCommercialMailtoUrl,
  buildCommercialWhatsAppUrl,
  COMMERCIAL_EMAIL,
  formatWhatsAppDisplay,
} from '@/src/config/commercial';
import { ENABLE_BASIC_EDUCATION } from '@/src/config/features';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import {
  clearPendingReferralCode,
  getPendingReferralCode,
} from '@/src/lib/referral/referralStorage';
import { useApp } from '@/src/stores/appContext';
import {
  CURRENT_TERMS_VERSION,
  type AccountProfileType,
  type AgeBand,
  type OrgType,
  type ProblemDetails,
} from '@/src/types/contracts';
import { AuthSplitShell } from '../components/AuthSplitShell';
import {
  evaluatePasswordPolicy,
  PasswordStrengthMeter,
} from '../components/PasswordStrengthMeter';

interface RegisterAccountScreenProps {
  onGoLogin: () => void;
}

type RegistrationCardId = AccountProfileType | 'institutional_org';

const SCHOOL_GRADES_CYCLE_1 = ['7.ª Classe', '8.ª Classe', '9.ª Classe'];
const SCHOOL_GRADES_CYCLE_2 = ['10.ª Classe', '11.ª Classe', '12.ª Classe', '13.ª Classe'];

const ANGOLA_UNIVERSITIES = [
  'ISPTEC — Instituto Superior Politécnico de Tecnologias e Ciências',
  'UAN — Universidade Agostinho Neto',
  'UCAN — Universidade Católica de Angola',
  'ISUTIC — Instituto Superior de Tecnologias de Informação e Comunicação',
  'UMA — Universidade Metodista de Angola',
  'other',
];

/**
 * SCR-03 / SCR-153 (and SCR-110 for Autodidact) — Create Account (Multi-Institutional Registration)
 */
export function RegisterAccountScreen({ onGoLogin }: RegisterAccountScreenProps) {
  const { locale, adoptAuthSession, pushToast, openLegalDocument } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const profileCards = useMemo<
    Array<{
      id: RegistrationCardId;
      title: string;
      subtitle: string;
      emailPlaceholder: string;
      icon: React.ReactNode;
    }>
  >(() => {
    const cards: Array<{
      id: RegistrationCardId;
      title: string;
      subtitle: string;
      emailPlaceholder: string;
      icon: React.ReactNode;
    }> = [
      {
        id: 'general_education',
        title: L({ pt: 'Ensino Geral', en: 'Secondary School', fr: 'Enseignement Général' }),
        subtitle: L({ pt: '7.ª a 13.ª classe', en: 'Grades 7 to 13', fr: '7e à 13e année' }),
        emailPlaceholder: L({ pt: 'aluno@escola.ao', en: 'student@school.edu', fr: 'eleve@ecole.ao' }),
        icon: <BookOpenCheck className="h-4 w-4" />,
      },
      {
        id: 'university',
        title: L({ pt: 'Universitário', en: 'University', fr: 'Universitaire' }),
        subtitle: 'ISPTEC, UAN, UCAN...',
        emailPlaceholder: L({
          pt: 'estudante@isptec.co.ao',
          en: 'student@university.edu',
          fr: 'etudiant@universite.ao',
        }),
        icon: <GraduationCap className="h-4 w-4" />,
      },
      {
        id: 'professional',
        title: L({ pt: 'Profissional', en: 'Professional', fr: 'Professionnel' }),
        subtitle: L({
          pt: 'Academias, IT, finanças',
          en: 'Academies, IT, finance',
          fr: 'Académies, IT, finance',
        }),
        emailPlaceholder: L({
          pt: 'formando@academia.ao',
          en: 'name@company.com',
          fr: 'nom@entreprise.com',
        }),
        icon: <Briefcase className="h-4 w-4" />,
      },
      {
        id: 'autodidact',
        title: L({ pt: 'Autodidata', en: 'Self-Learner', fr: 'Autodidacte' }),
        subtitle: L({
          pt: 'Percurso independente',
          en: 'Independent track',
          fr: 'Parcours indépendant',
        }),
        emailPlaceholder: L({
          pt: 'o.teu.nome@gmail.com',
          en: 'your.name@gmail.com',
          fr: 'votre.nom@gmail.com',
        }),
        icon: <Lightbulb className="h-4 w-4" />,
      },
      {
        id: 'institutional_org',
        title: L({
          pt: 'Instituição / Empresa',
          en: 'Institution / Company',
          fr: 'Institution / Entreprise',
        }),
        subtitle: L({
          pt: 'Painel Institucional',
          en: 'Institutional Panel',
          fr: 'Portail Institutionnel',
        }),
        emailPlaceholder: L({
          pt: 'gestor@empresa.ao',
          en: 'manager@company.com',
          fr: 'gestionnaire@entreprise.com',
        }),
        icon: <Building2 className="h-4 w-4" />,
      },
    ];
    return cards.filter((card) => ENABLE_BASIC_EDUCATION || card.id !== 'general_education');
  }, [locale]);

  const fourPillars = useMemo(
    () => [
      {
        icon: <FolderKanban className="h-4 w-4 text-[#38BDF8]" />,
        title: L({
          pt: 'Multi-Fontes Sem Atrito',
          en: 'Frictionless Multi-Source Library',
          fr: 'Multi-Sources Sans Friction',
        }),
        desc: L({
          pt: 'Organiza PDFs, textos, apontamentos e documentos de estudo numa biblioteca unificada.',
          en: 'Organize PDFs, texts, notes, and study documents in a single unified library.',
          fr: 'Organisez vos PDF, textes, notes et documents d’étude dans une bibliothèque unifiée.',
        }),
      },
      {
        icon: <BookOpen className="h-4 w-4 text-[#38BDF8]" />,
        title: L({
          pt: 'Retenção e Progresso',
          en: 'Retention & Progress',
          fr: 'Rétention et Progrès',
        }),
        desc: L({
          pt: 'Acompanha a tua evolução por disciplina com estudo estruturado e revisão contínua.',
          en: 'Track your growth by subject with structured study and continuous review.',
          fr: 'Suivez votre progression par matière grâce à une étude structurée et continue.',
        }),
      },
      {
        icon: <Building2 className="h-4 w-4 text-[#38BDF8]" />,
        title: L({
          pt: 'Multi-Institucional',
          en: 'Multi-Institutional',
          fr: 'Multi-Institutionnel',
        }),
        desc: L({
          pt: 'Concebido para universidades, academias técnicas, centros de formação e autodidatas.',
          en: 'Built for universities, technical academies, training centers, and self-learners.',
          fr: 'Conçu pour les universités, académies techniques, centres de formation et autodidactes.',
        }),
      },
      {
        icon: <Sparkles className="h-4 w-4 text-[#38BDF8]" />,
        title: L({
          pt: 'Tutor Kudu Contextual',
          en: 'Contextual Tutor Kudu',
          fr: 'Tuteur Kudu Contextuel',
        }),
        desc: L({
          pt: 'Explicações claras e sínteses ancoradas nas tuas próprias fontes de estudo.',
          en: 'Clear explanations and syntheses grounded strictly in your own study sources.',
          fr: 'Des explications claires et synthèses ancrées dans vos propres sources d’étude.',
        }),
      },
    ],
    [locale],
  );

  const [selectedCardId, setSelectedCardId] = useState<RegistrationCardId>(
    ENABLE_BASIC_EDUCATION ? 'general_education' : 'university',
  );
  const isInstitutionalSignup = selectedCardId === 'institutional_org';
  const profileType: AccountProfileType =
    selectedCardId === 'institutional_org' ? 'professional' : selectedCardId;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [institution, setInstitution] = useState(ANGOLA_UNIVERSITIES[0]);
  const [schoolName, setSchoolName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('10.ª Classe');
  const [ageBand, setAgeBand] = useState<AgeBand>('16_to_17');
  const [guardianContactEmail, setGuardianContactEmail] = useState('');
  const [customInstitution, setCustomInstitution] = useState('');
  const [studyFocus, setStudyFocus] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState<OrgType>('corporate');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<ProblemDetails | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const pendingReferralCode = useMemo(() => getPendingReferralCode(), []);

  const selectedCard = profileCards.find((c) => c.id === selectedCardId) ?? profileCards[0];
  const policy = evaluatePasswordPolicy(password, 'register', locale);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;
  const isMinorBand = ageBand === 'under_16' || ageBand === '16_to_17';

  const formatGradeLabel = (raw: string) => {
    const num = raw.match(/\d+/)?.[0];
    if (!num) return raw;
    return L({
      pt: `${num}.ª Classe`,
      en: `Grade ${num}`,
      fr: `${num}e année`,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);
    setClientError(null);

    if (!policy.isValid) {
      setClientError(
        L({
          pt: 'A palavra-passe deve cumprir os 3 critérios: 8+ caracteres, letra maiúscula e número ou símbolo.',
          en: 'Password must meet all 3 criteria: 8+ characters, an uppercase letter, and a number or symbol.',
          fr: 'Le mot de passe doit respecter les 3 critères : 8+ caractères, une majuscule et un chiffre ou symbole.',
        }),
      );
      return;
    }
    if (password !== confirmPassword) {
      setClientError(
        L({
          pt: 'As palavras-passe introduzidas não coincidem.',
          en: 'The entered passwords do not match.',
          fr: 'Les mots de passe saisis ne correspondent pas.',
        }),
      );
      return;
    }
    if (!acceptedTerms) {
      setClientError(
        L({
          pt: 'É necessário aceitar os Termos de Serviço e a Política de Privacidade.',
          en: 'You must accept the Terms of Service and Privacy Policy.',
          fr: 'Vous devez accepter les Conditions de Service et la Politique de Confidentialité.',
        }),
      );
      return;
    }

    if (isInstitutionalSignup && organizationName.trim().length < 2) {
      setClientError(
        L({
          pt: 'Indique o Nome da Organização (mínimo 2 caracteres).',
          en: 'Please enter the Organization Name (at least 2 characters).',
          fr: "Veuillez indiquer le nom de l'organisation (minimum 2 caractères).",
        }),
      );
      return;
    }

    const trimmedGuardian = guardianContactEmail.trim();
    if (
      profileType === 'general_education' &&
      isMinorBand &&
      trimmedGuardian &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedGuardian)
    ) {
      setClientError(
        L({
          pt: 'O e-mail do encarregado de educação não tem um formato válido.',
          en: 'The parent/guardian email format is not valid.',
          fr: "L'adresse e-mail du tuteur légal n'est pas valide.",
        }),
      );
      return;
    }

    const otherUniLabel = L({
      pt: 'Outra Instituição de Ensino Superior',
      en: 'Other Higher Education Institution',
      fr: 'Autre Établissement Supérieur',
    });

    const resolvedInstitution = isInstitutionalSignup
      ? organizationName.trim()
      : profileType === 'general_education'
        ? schoolName.trim() || L({ pt: 'Ensino Secundário / Médio', en: 'Secondary School', fr: 'Enseignement Secondaire' })
        : profileType === 'university'
          ? institution === 'other'
            ? otherUniLabel
            : institution
          : profileType === 'professional'
            ? customInstitution.trim() ||
              L({
                pt: 'Academia / Formação Profissional',
                en: 'Academy / Professional Training',
                fr: 'Académie / Formation Professionnelle',
              })
            : studyFocus.trim()
              ? `${L({ pt: 'Autodidata', en: 'Self-Learner', fr: 'Autodidacte' })} · ${studyFocus.trim()}`
              : L({ pt: 'Percurso Autodidata', en: 'Self-Learner Track', fr: 'Parcours Autodidacte' });

    setSubmitting(true);
    try {
      const res = await kudulaApi.registerAccount({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
        profileType,
        institution: resolvedInstitution,
        gradeLevel: profileType === 'general_education' ? gradeLevel : undefined,
        ageBand: profileType === 'general_education' ? ageBand : undefined,
        guardianContactEmail:
          profileType === 'general_education' && isMinorBand && trimmedGuardian
            ? trimmedGuardian
            : undefined,
        locale,
        termsAccepted: true,
        termsVersion: CURRENT_TERMS_VERSION,
        ref: pendingReferralCode ?? undefined,
        ...(isInstitutionalSignup
          ? {
              createOrganization: true,
              organizationName: organizationName.trim(),
              organizationType,
            }
          : {}),
      });
      clearPendingReferralCode();
      await adoptAuthSession(res.data, {
        fromRegistration: true,
        redirectTo: isInstitutionalSignup ? 'institutional' : undefined,
      });
      pushToast({
        tone: 'success',
        title: isInstitutionalSignup
          ? L({
              pt: 'Organização e conta criadas com sucesso',
              en: 'Organization and account created successfully',
              fr: 'Organisation et compte créés avec succès',
            })
          : L({
              pt: 'Conta Kudula criada com sucesso',
              en: 'Kudula account created successfully',
              fr: 'Compte Kudula créé avec succès',
            }),
        description: isInstitutionalSignup
          ? L({
              pt: `Bem-vindo, ${res.data.user.name}. O Painel Institucional de ${organizationName.trim()} está pronto.`,
              en: `Welcome, ${res.data.user.name}. The Institutional Panel for ${organizationName.trim()} is ready.`,
              fr: `Bienvenue, ${res.data.user.name}. Le portail institutionnel de ${organizationName.trim()} est prêt.`,
            })
          : L({
              pt: `Bem-vindo, ${res.data.user.name}. Vamos configurar o teu espaço de estudo.`,
              en: `Welcome, ${res.data.user.name}. Let's set up your study workspace.`,
              fr: `Bienvenue, ${res.data.user.name}. Configurons votre espace d'étude.`,
            }),
      });
    } catch (err) {
      if (err instanceof KudulaApiError) {
        setProblem(err.problem);
      } else {
        setClientError(
          L({
            pt: 'Não foi possível concluir o registo. Tente novamente.',
            en: 'Could not complete registration. Please try again.',
            fr: "Impossible de terminer l'inscription. Veuillez réessayer.",
          }),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      ratio="asymmetric"
      screenCode={
        isInstitutionalSignup
          ? L({
              pt: 'SCR-03 · Registo Institucional / Empresa',
              en: 'SCR-03 · Institutional / Company Sign-Up',
              fr: 'SCR-03 · Inscription Institution / Entreprise',
            })
          : profileType === 'autodidact'
            ? L({
                pt: 'SCR-03 / SCR-110 · Conta Autodidata',
                en: 'SCR-03 / SCR-110 · Self-Learner Account',
                fr: 'SCR-03 / SCR-110 · Compte Autodidacte',
              })
            : profileType === 'general_education'
              ? L({
                  pt: 'SCR-03 · Estudante Ensino Geral (7.ª–13.ª)',
                  en: 'SCR-03 · Secondary Student (Grades 7–13)',
                  fr: 'SCR-03 · Élève Enseignement Général (7e–13e)',
                })
              : L({
                  pt: 'SCR-03 · Registo Multi-Institucional',
                  en: 'SCR-03 · Multi-Institutional Sign-Up',
                  fr: 'SCR-03 · Inscription Multi-Institutionnelle',
                })
      }
      leftHeaderBadge={L({
        pt: 'Acesso Multi-Institucional',
        en: 'Multi-Institutional Access',
        fr: 'Accès Multi-Institutionnel',
      })}
      leftContent={
        <div className="space-y-6">
          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
              {L({
                pt: 'Começa a tua jornada de aprendizagem com clareza.',
                en: 'Start your learning journey with clarity.',
                fr: "Commencez votre parcours d'apprentissage avec clarté.",
              })}
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">
              {L({
                pt: 'Aprende ao teu próprio ritmo ou integrado na tua instituição. Une universidades, academias técnicas, centros de formação profissional e o teu percurso autodidata num único workspace.',
                en: 'Learn at your own pace or integrated with your institution. Bring together universities, technical academies, training centers, and your self-directed path in one workspace.',
                fr: 'Apprenez à votre rythme ou avec votre institution. Réunissez universités, académies techniques, centres de formation et parcours autodidacte dans un seul espace.',
              })}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#1B263B]/75 p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#93C5FD]">
                {L({
                  pt: '4 Pilares da Experiência Kudula',
                  en: '4 Pillars of the Kudula Experience',
                  fr: "4 Piliers de l'Expérience Kudula",
                })}
              </span>
              <span className="font-mono text-[10px] text-[#94A3B8]">Core 1.0</span>
            </div>
            <div className="space-y-2.5">
              {fourPillars.map((pillar) => (
                <div
                  key={pillar.title}
                  className="flex items-start gap-3 rounded-lg bg-white/[0.04] p-2.5"
                >
                  <span className="mt-0.5 shrink-0">{pillar.icon}</span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{pillar.title}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#CBD5E1]">
                      {pillar.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      }
      leftFooter={
        <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3 text-[11px] leading-relaxed text-[#CBD5E1]">
          <span className="font-semibold text-[#BAE6FD]">
            {L({
              pt: 'Ecossistema Conectado:',
              en: 'Connected Ecosystem:',
              fr: 'Écosystème Connecté :',
            })}
          </span>{' '}
          {L({
            pt: 'ISPTEC · UAN · UCAN · ISUTIC · Academias Técnicas · Centros Profissionais · Comunidades Autodidatas',
            en: 'ISPTEC · UAN · UCAN · ISUTIC · Technical Academies · Training Centers · Self-Learner Communities',
            fr: 'ISPTEC · UAN · UCAN · ISUTIC · Académies Techniques · Centres Professionnels · Communautés Autodidactes',
          })}
        </div>
      }
      rightContent={
        <div className="w-full space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
                {L({
                  pt: 'Criar Conta Kudula',
                  en: 'Create Kudula Account',
                  fr: 'Créer un Compte Kudula',
                })}
              </h2>
              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Regista-te em menos de 2 minutos para iniciar o teu espaço de aprendizagem.',
                  en: 'Sign up in under 2 minutes to launch your learning workspace.',
                  fr: "Inscrivez-vous en moins de 2 minutes pour démarrer votre espace d'apprentissage.",
                })}
              </p>
            </div>
            <span className="rounded-md border border-[var(--color-accent-cyan)]/30 bg-[var(--color-accent-cyan)]/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--color-accent-cyan)]">
              {L({ pt: 'Acesso Livre', en: 'Open Access', fr: 'Accès Libre' })}
            </span>
          </div>

          {pendingReferralCode && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-[var(--color-text-primary)]">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  {L({
                    pt: 'Convite de Membro Fundador aplicado automaticamente:',
                    en: 'Founding Member invite automatically applied:',
                    fr: 'Invitation Membre Fondateur appliquée automatiquement :',
                  })}
                </span>
              </div>
              <span className="font-mono text-[11px] font-bold text-amber-600 dark:text-amber-300">
                {pendingReferralCode}
              </span>
            </div>
          )}

          {/* 4 Interactive Profile Selector Cards */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--color-text-secondary)]">
              {L({
                pt: 'Seleciona o teu perfil de entrada:',
                en: 'Select your starting profile:',
                fr: 'Sélectionnez votre profil de départ :',
              })}
            </span>
            <div
              className={`grid gap-2.5 ${
                profileCards.length <= 3
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : 'grid-cols-2 sm:grid-cols-4'
              }`}
              role="radiogroup"
              aria-label={L({ pt: 'Perfil de conta', en: 'Account profile', fr: 'Profil de compte' })}
            >
              {profileCards.map((card) => {
                const selected = selectedCardId === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSelectedCardId(card.id)}
                    className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[var(--color-action-primary)] bg-[#131B2E] text-white dark:bg-[var(--color-action-primary)]/18 dark:text-[var(--color-text-primary)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={
                          selected
                            ? 'text-[#38BDF8] dark:text-[var(--color-accent-cyan)]'
                            : 'text-[var(--color-text-secondary)]'
                        }
                      >
                        {card.icon}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          selected ? 'bg-[#38BDF8]' : 'bg-[var(--color-border-strong)]'
                        }`}
                      />
                    </div>
                    <div>
                      <p className="text-xs font-semibold leading-tight">{card.title}</p>
                      <p
                        className={`mt-0.5 text-[11px] ${
                          selected
                            ? 'text-[#CBD5E1] dark:text-[var(--color-text-secondary)]'
                            : 'text-[var(--color-text-muted)]'
                        }`}
                      >
                        {card.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {problem && <ErrorState problem={problem} />}
          {clientError && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/8 px-3.5 py-2.5 text-xs font-medium text-[var(--color-status-error)]"
            >
              {clientError}
            </div>
          )}

          {/* Registration Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Full Name */}
            <div className="space-y-1">
              <label
                htmlFor="reg-fullname"
                className="block text-xs font-medium text-[var(--color-text-primary)]"
              >
                {L({ pt: 'Nome Completo', en: 'Full Name', fr: 'Nom Complet' })}
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="reg-fullname"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={L({
                    pt: 'Ex.: Cláudia dos Santos Silva',
                    en: 'e.g. Cláudia dos Santos Silva',
                    fr: 'Ex. : Cláudia dos Santos Silva',
                  })}
                  className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-9 pr-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
            </div>

            {/* Contextual Profile Fields */}
            {profileType === 'general_education' && (
              <div className="space-y-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="reg-grade"
                      className="block text-xs font-medium text-[var(--color-text-primary)]"
                    >
                      {L({ pt: 'Classe escolar', en: 'School grade', fr: 'Niveau scolaire' })}
                    </label>
                    <select
                      id="reg-grade"
                      value={gradeLevel}
                      onChange={(e) => setGradeLevel(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    >
                      <optgroup
                        label={L({
                          pt: 'I Ciclo Secundário (7.ª a 9.ª)',
                          en: 'Lower Secondary (Grades 7 to 9)',
                          fr: '1er Cycle Secondaire (7e à 9e)',
                        })}
                      >
                        {SCHOOL_GRADES_CYCLE_1.map((g) => (
                          <option key={g} value={g}>
                            {formatGradeLabel(g)}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup
                        label={L({
                          pt: 'II Ciclo / Ensino Médio (10.ª a 13.ª)',
                          en: 'Upper Secondary (Grades 10 to 13)',
                          fr: '2e Cycle / Lycée (10e à 13e)',
                        })}
                      >
                        {SCHOOL_GRADES_CYCLE_2.map((g) => (
                          <option key={g} value={g}>
                            {formatGradeLabel(g)}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="reg-ageband"
                      className="block text-xs font-medium text-[var(--color-text-primary)]"
                    >
                      {L({ pt: 'Faixa etária', en: 'Age group', fr: "Tranche d'âge" })}
                    </label>
                    <select
                      id="reg-ageband"
                      value={ageBand}
                      onChange={(e) => setAgeBand(e.target.value as AgeBand)}
                      className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    >
                      <option value="under_16">
                        {L({ pt: 'Menos de 16 anos', en: 'Under 16', fr: 'Moins de 16 ans' })}
                      </option>
                      <option value="16_to_17">
                        {L({ pt: '16 a 17 anos', en: '16 to 17 years', fr: '16 à 17 ans' })}
                      </option>
                      <option value="18_plus">
                        {L({ pt: '18 anos ou mais', en: '18 or older', fr: '18 ans ou plus' })}
                      </option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reg-school"
                    className="block text-xs font-medium text-[var(--color-text-primary)]"
                  >
                    {L({
                      pt: 'Escola, Colégio ou Instituto Médio (opcional)',
                      en: 'School, High School, or Technical Institute (optional)',
                      fr: 'École, Collège ou Lycée (optionnel)',
                    })}
                  </label>
                  <input
                    id="reg-school"
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder={L({
                      pt: 'Ex.: Liceu Mutu-ya-Kevela, IMIL, Colégio São José...',
                      en: 'e.g. Liceu Mutu-ya-Kevela, IMIL, São José High School...',
                      fr: 'Ex. : Lycée Mutu-ya-Kevela, IMIL, Collège São José...',
                    })}
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>

                {isMinorBand && (
                  <div className="space-y-2.5 rounded-lg border border-[var(--color-action-primary)]/25 bg-[var(--color-bg-surface)] p-3">
                    <div className="flex items-start gap-2 text-xs">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
                      <div>
                        <p className="font-semibold text-[var(--color-text-primary)]">
                          {L({
                            pt: 'Modo Seguro Pedagógico activado automaticamente',
                            en: 'Pedagogical Safe Mode enabled automatically',
                            fr: 'Mode Pédagogique Sécurisé activé automatiquement',
                          })}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                          {L({
                            pt: 'Linguagem adaptada, ambiente privado sem partilha pública e protecção reforçada para menores. Não recolhemos data de nascimento.',
                            en: 'Adapted language, private environment with no public sharing, and enhanced minor protection. We do not collect dates of birth.',
                            fr: 'Langage adapté, espace privé sans partage public et protection renforcée des mineurs. Nous ne collectons aucune date de naissance.',
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="reg-guardian-email"
                        className="block text-[11px] font-medium text-[var(--color-text-primary)]"
                      >
                        {L({
                          pt: 'E-mail do Encarregado de Educação (opcional)',
                          en: 'Parent / Guardian Email (optional)',
                          fr: 'E-mail du Responsable Légal (optionnel)',
                        })}
                      </label>
                      <input
                        id="reg-guardian-email"
                        type="email"
                        value={guardianContactEmail}
                        onChange={(e) => setGuardianContactEmail(e.target.value)}
                        placeholder={L({
                          pt: 'encarregado@exemplo.ao (opcional)',
                          en: 'guardian@example.com (optional)',
                          fr: 'tuteur@exemple.ao (optionnel)',
                        })}
                        className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {profileType === 'university' && (
              <div className="space-y-1">
                <label
                  htmlFor="reg-university"
                  className="block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {L({
                    pt: 'Universidade / Instituto',
                    en: 'University / Institute',
                    fr: 'Université / Institut',
                  })}
                </label>
                <select
                  id="reg-university"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  {ANGOLA_UNIVERSITIES.map((uni) => (
                    <option key={uni} value={uni}>
                      {uni === 'other'
                        ? L({
                            pt: 'Outra Instituição de Ensino Superior',
                            en: 'Other Higher Education Institution',
                            fr: 'Autre Établissement Supérieur',
                          })
                        : uni}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isInstitutionalSignup && (
              <div className="space-y-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="reg-org-name"
                      className="block text-xs font-medium text-[var(--color-text-primary)]"
                    >
                      {L({
                        pt: 'Nome da Organização',
                        en: 'Organization Name',
                        fr: "Nom de l'Organisation",
                      })}
                    </label>
                    <div className="relative">
                      <Building2
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                        aria-hidden="true"
                      />
                      <input
                        id="reg-org-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        placeholder={L({
                          pt: 'Ex.: Nulongi Tech ou Universidade Agostinho Neto',
                          en: 'e.g. Nulongi Tech or Universidade Agostinho Neto',
                          fr: 'Ex. : Nulongi Tech ou Universidade Agostinho Neto',
                        })}
                        className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-9 pr-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="reg-org-type"
                      className="block text-xs font-medium text-[var(--color-text-primary)]"
                    >
                      {L({
                        pt: 'Tipo de Organização',
                        en: 'Organization Type',
                        fr: "Type d'Organisation",
                      })}
                    </label>
                    <select
                      id="reg-org-type"
                      value={organizationType}
                      onChange={(e) => setOrganizationType(e.target.value as OrgType)}
                      className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    >
                      <option value="corporate">
                        {L({
                          pt: 'Empresa / Corporativo',
                          en: 'Company / Corporate',
                          fr: 'Entreprise / Corporate',
                        })}
                      </option>
                      <option value="university">
                        {L({
                          pt: 'Universidade',
                          en: 'University',
                          fr: 'Université',
                        })}
                      </option>
                      <option value="academy">
                        {L({
                          pt: 'Centro de Formação',
                          en: 'Training Center',
                          fr: 'Centre de Formation',
                        })}
                      </option>
                    </select>
                  </div>
                </div>

                {/* Pilot terms & direct commercial contact block */}
                <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {L({
                        pt: 'Modo Piloto incluído: 30 dias · até 30 lugares',
                        en: 'Pilot Mode included: 30 days · up to 30 seats',
                        fr: 'Mode Pilote inclus : 30 jours · jusqu’à 30 places',
                      })}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                      {L({
                        pt: 'Sem renovação automática',
                        en: 'No auto-renewal',
                        fr: 'Sans renouvellement auto',
                      })}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Precisa de mais lugares, plano anual ou acompanhamento dedicado? Fale directamente com a equipa comercial:',
                      en: 'Need more seats, an annual plan, or dedicated onboarding? Reach our commercial team directly:',
                      fr: 'Besoin de plus de places ou d’un accompagnement dédié ? Contactez directement notre équipe commerciale :',
                    })}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <a
                      href={buildCommercialMailtoUrl(organizationName)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 text-[11px] font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] transition-colors"
                    >
                      <Mail className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                      <span>{COMMERCIAL_EMAIL}</span>
                    </a>
                    <a
                      href={buildCommercialWhatsAppUrl(organizationName)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-semibold text-white hover:bg-emerald-700 transition-colors"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>
                        WhatsApp Comercial ({formatWhatsAppDisplay()})
                      </span>
                    </a>
                  </div>
                </div>
              </div>
            )}

            {!isInstitutionalSignup && profileType === 'professional' && (
              <div className="space-y-1">
                <label
                  htmlFor="reg-org"
                  className="block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {L({
                    pt: 'Academia, Centro de Formação ou Empresa (opcional)',
                    en: 'Academy, Training Center, or Company (optional)',
                    fr: 'Académie, Centre de Formation ou Entreprise (optionnel)',
                  })}
                </label>
                <input
                  id="reg-org"
                  type="text"
                  value={customInstitution}
                  onChange={(e) => setCustomInstitution(e.target.value)}
                  placeholder={L({
                    pt: 'Ex.: Academia de Engenharia / Equipa de Dados',
                    en: 'e.g. Engineering Academy / Data Team',
                    fr: "Ex. : Académie d'Ingénierie / Équipe Data",
                  })}
                  className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
            )}

            {!isInstitutionalSignup && profileType === 'autodidact' && (
              <div className="space-y-1">
                <label
                  htmlFor="reg-focus"
                  className="block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {L({
                    pt: 'Área principal de estudo independente (opcional)',
                    en: 'Main independent study area (optional)',
                    fr: "Domaine principal d'étude indépendante (optionnel)",
                  })}
                </label>
                <input
                  id="reg-focus"
                  type="text"
                  value={studyFocus}
                  onChange={(e) => setStudyFocus(e.target.value)}
                  placeholder={L({
                    pt: 'Ex.: Ciência da Computação, Economia, Inglês Técnico',
                    en: 'e.g. Computer Science, Economics, Technical English',
                    fr: 'Ex. : Informatique, Économie, Anglais Technique',
                  })}
                  className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
              </div>
            )}

            {/* Email & Phone Dual Column */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {L({
                    pt: 'E-mail Académico ou Pessoal',
                    en: 'Academic or Personal Email',
                    fr: 'E-mail Académique ou Personnel',
                  })}
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={selectedCard.emailPlaceholder}
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-9 pr-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reg-phone"
                  className="block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {L({ pt: 'Telemóvel (Angola)', en: 'Phone Number', fr: 'Téléphone' })}
                </label>
                <div className="relative">
                  <Phone
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+244 923 000 000"
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-9 pr-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Password & Confirm Dual Column */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  {L({ pt: 'Palavra-passe', en: 'Password', fr: 'Mot de passe' })}
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] pl-9 pr-9 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={
                      showPass
                        ? L({ pt: 'Ocultar palavra-passe', en: 'Hide password', fr: 'Masquer le mot de passe' })
                        : L({ pt: 'Mostrar palavra-passe', en: 'Show password', fr: 'Afficher le mot de passe' })
                    }
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="reg-confirm"
                    className="block text-xs font-medium text-[var(--color-text-primary)]"
                  >
                    {L({
                      pt: 'Confirmar Palavra-passe',
                      en: 'Confirm Password',
                      fr: 'Confirmer le mot de passe',
                    })}
                  </label>
                  {passwordsMatch && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-status-success)]">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{L({ pt: 'Coincidem', en: 'Match', fr: 'Identiques' })}</span>
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="reg-confirm"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`h-10 w-full rounded-lg border bg-[var(--color-bg-surface)] pl-9 pr-9 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none ${
                      passwordsMismatch
                        ? 'border-[var(--color-status-error)]'
                        : 'border-[var(--color-border-strong)] focus:border-[var(--color-action-primary)]'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label={
                      showConfirm
                        ? L({ pt: 'Ocultar confirmação', en: 'Hide confirmation', fr: 'Masquer la confirmation' })
                        : L({ pt: 'Mostrar confirmação', en: 'Show confirmation', fr: 'Afficher la confirmation' })
                    }
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Live Password Strength Meter */}
            <PasswordStrengthMeter password={password} mode="register" />

            {/* Minor Parental / Guardian Authorization Notice (Under 18) */}
            {profileType === 'general_education' && isMinorBand && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-[var(--color-text-primary)] space-y-1">
                <p className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {L({
                      pt: 'Autorização do Encarregado de Educação (Menor de 18 anos)',
                      en: 'Parent / Legal Guardian Authorization (Under 18)',
                      fr: 'Autorisation du Tuteur Légal (Moins de 18 ans)',
                    })}
                  </span>
                </p>
                <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Por seres menor de 18 anos, confirma que tens autorização do teu pai, mãe ou encarregado de educação para criar esta conta. O Modo Seguro para Menores será activado automaticamente. ',
                    en: 'Because you are under 18, please confirm you have permission from your parent or legal guardian to create this account. Minor Safe Mode will be enabled automatically. ',
                    fr: 'Comme vous avez moins de 18 ans, confirmez disposer de l’autorisation de votre parent ou tuteur légal. Le Mode Sécurisé Mineurs sera activé automatiquement. ',
                  })}
                  <a
                    href="/legal/minors"
                    onClick={(e) => {
                      e.preventDefault();
                      openLegalDocument('minors');
                    }}
                    className="font-semibold text-[var(--color-action-primary)] underline"
                  >
                    {L({
                      pt: 'Ler Anexo de Protecção de Menores',
                      en: 'Read Minors Protection Annex',
                      fr: 'Lire l’Annexe de Protection des Mineurs',
                    })}
                  </a>
                </p>
              </div>
            )}

            {/* Auditable Clickwrap Legal Consent */}
            <label className="flex items-start gap-2.5 pt-1 text-xs text-[var(--color-text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                required
                className="mt-0.5 h-4 w-4 rounded border-[var(--color-border-strong)] accent-[var(--color-action-primary)]"
              />
              <span className="leading-snug">
                {L({
                  pt: (
                    <>
                      Li e aceito os{' '}
                      <a
                        href="/legal/terms"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegalDocument('terms');
                        }}
                        className="font-semibold text-[var(--color-action-primary)] underline hover:opacity-80"
                      >
                        Termos e Condições de Uso
                      </a>{' '}
                      (v{CURRENT_TERMS_VERSION}), a{' '}
                      <a
                        href="/legal/privacy"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegalDocument('privacy');
                        }}
                        className="font-semibold text-[var(--color-action-primary)] underline hover:opacity-80"
                      >
                        Política de Privacidade
                      </a>{' '}
                      e a{' '}
                      <a
                        href="/legal/copyright"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegalDocument('copyright');
                        }}
                        className="font-semibold text-[var(--color-action-primary)] underline hover:opacity-80"
                      >
                        Política de Direitos de Autor
                      </a>{' '}
                      (Lei n.º 22/11 · Lei n.º 15/14 · RGPD).
                    </>
                  ),
                  en: (
                    <>
                      I have read and accept the{' '}
                      <a
                        href="/legal/terms"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegalDocument('terms');
                        }}
                        className="font-semibold text-[var(--color-action-primary)] underline hover:opacity-80"
                      >
                        Terms of Use
                      </a>{' '}
                      (v{CURRENT_TERMS_VERSION}),{' '}
                      <a
                        href="/legal/privacy"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegalDocument('privacy');
                        }}
                        className="font-semibold text-[var(--color-action-primary)] underline hover:opacity-80"
                      >
                        Privacy Policy
                      </a>
                      , and{' '}
                      <a
                        href="/legal/copyright"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegalDocument('copyright');
                        }}
                        className="font-semibold text-[var(--color-action-primary)] underline hover:opacity-80"
                      >
                        Copyright Policy
                      </a>{' '}
                      (Angola Law 22/11 · Law 15/14 · GDPR).
                    </>
                  ),
                  fr: (
                    <>
                      J’ai lu et j’accepte les{' '}
                      <a
                        href="/legal/terms"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegalDocument('terms');
                        }}
                        className="font-semibold text-[var(--color-action-primary)] underline hover:opacity-80"
                      >
                        Conditions d’Utilisation
                      </a>{' '}
                      (v{CURRENT_TERMS_VERSION}), la{' '}
                      <a
                        href="/legal/privacy"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegalDocument('privacy');
                        }}
                        className="font-semibold text-[var(--color-action-primary)] underline hover:opacity-80"
                      >
                        Politique de Confidentialité
                      </a>{' '}
                      et la{' '}
                      <a
                        href="/legal/copyright"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegalDocument('copyright');
                        }}
                        className="font-semibold text-[var(--color-action-primary)] underline hover:opacity-80"
                      >
                        Politique de Droits d’Auteur
                      </a>{' '}
                      (Loi n° 22/11 · Loi n° 15/14 · RGPD).
                    </>
                  ),
                })}
              </span>
            </label>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              disabled={!acceptedTerms || submitting}
              rightIcon={<ArrowRight className="h-4 w-4" />}
              className="w-full"
            >
              {L({
                pt: 'Criar Conta Kudula',
                en: 'Create Kudula Account',
                fr: 'Créer un Compte Kudula',
              })}
            </Button>
          </form>

          {/* Back to Login */}
          <p className="text-center text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'Já tens uma conta activa?',
              en: 'Already have an active account?',
              fr: 'Vous avez déjà un compte actif ?',
            })}{' '}
            <button
              type="button"
              onClick={onGoLogin}
              className="font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
            >
              {L({ pt: 'Entrar na Conta', en: 'Sign In', fr: 'Se Connecter' })}
            </button>
          </p>
        </div>
      }
    />
  );
}

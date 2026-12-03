import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Mail,
  MessageCircle,
  Printer,
  RotateCw,
  Share2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { generateQrMatrix } from '@/src/lib/qr/qrGenerator';
import {
  buildMemberInviteUrl,
  buildWhatsAppShareMessage,
  formatMemberPassNumber,
} from '@/src/lib/referral/referralStorage';
import { useApp } from '@/src/stores/appContext';
import { renderMemberPassPng } from './renderMemberPassPng';

const KUDU_PORTRAIT_SRC = '/assets/aistudio/screen_f834d45d.png';

function formatMemberSince(iso: string | undefined, locale: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  const intlLocale = locale === 'en-US' ? 'en-US' : locale === 'fr-FR' ? 'fr-FR' : 'pt-PT';
  return date.toLocaleDateString(intlLocale, { day: '2-digit', month: 'short', year: 'numeric' });
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function openExternalLinkSafely(url: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function WelcomeMemberCardModal() {
  const { user, isAuthenticated, memberPassOpen, closeMemberPass, locale, pushToast } = useApp();
  const L = useCallback(
    <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map),
    [locale],
  );

  const [flipped, setFlipped] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35 });
  const [copiedLink, setCopiedLink] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [busyAction, setBusyAction] = useState<'whatsapp' | 'download' | 'email' | null>(null);
  const [printModeActive, setPrintModeActive] = useState(false);

  const cardStageRef = useRef<HTMLDivElement | null>(null);

  const memberNumberFormatted = useMemo(
    () => formatMemberPassNumber(user?.memberNumber),
    [user?.memberNumber],
  );
  const referralCode = user?.referralCode || 'KUDU-0001';
  const referralsCount = Math.max(0, user?.referralsCount ?? 0);
  const inviteUrl = useMemo(() => buildMemberInviteUrl(referralCode), [referralCode]);
  const memberSince = useMemo(
    () => formatMemberSince(user?.createdAt, locale),
    [user?.createdAt, locale],
  );

  const qrMatrix = useMemo(() => {
    try {
      return generateQrMatrix(inviteUrl);
    } catch {
      return generateQrMatrix(`https://kudula.ao/?ref=${referralCode}`);
    }
  }, [inviteUrl, referralCode]);

  const nextMilestone = referralsCount < 3 ? 3 : referralsCount < 10 ? 10 : 25;
  const milestoneProgress = Math.min(100, Math.round((referralsCount / nextMilestone) * 100));

  useEffect(() => {
    if (!memberPassOpen) {
      setFlipped(false);
      setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });
      setCopiedLink(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void closeMemberPass();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [memberPassOpen, closeMemberPass]);

  useEffect(() => {
    const onAfterPrint = () => setPrintModeActive(false);
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardStageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 14;
    const rx = (0.5 - py) * 11;
    setTilt({
      rx,
      ry,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });
  };

  const buildPngAsset = useCallback(async () => {
    if (!user) throw new Error('Utilizador não autenticado.');
    return renderMemberPassPng({
      name: user.name,
      institution: user.institution || 'Kudula Learning Studio',
      courseOrFocus: user.courseOrFocus,
      memberNumber: user.memberNumber,
      referralCode,
      referralsCount,
      createdAt: user.createdAt,
    });
  }, [user, referralCode, referralsCount]);

  const handleDownloadPng = async () => {
    if (!user || busyAction) return;
    setBusyAction('download');
    try {
      const asset = await buildPngAsset();
      triggerFileDownload(asset.blob, 'passe-kudula.png');
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Passe guardado em PNG',
          en: 'Member Pass saved as PNG',
          fr: 'Passe enregistré en PNG',
        }),
        description: L({
          pt: 'A imagem passe-kudula.png está pronta para partilha no WhatsApp ou Stories.',
          en: 'passe-kudula.png is ready to share on WhatsApp or Stories.',
          fr: 'passe-kudula.png est prêt à être partagé sur WhatsApp ou en Story.',
        }),
      });
    } catch {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível gerar a imagem',
          en: 'Could not generate image',
          fr: 'Impossible de générer l’image',
        }),
        description: L({
          pt: 'Tente novamente dentro de alguns instantes.',
          en: 'Please try again in a moment.',
          fr: 'Veuillez réessayer dans un instant.',
        }),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleWhatsAppShare = async () => {
    if (!user || busyAction) return;
    setBusyAction('whatsapp');
    const shareText = buildWhatsAppShareMessage(user.memberNumber, referralCode);

    try {
      const asset = await buildPngAsset();
      const shareData: ShareData = {
        files: [asset.file],
        title: 'Meu Passe Kudula',
        text: shareText,
      };

      const canNativeShareFile =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [asset.file] });

      if (canNativeShareFile) {
        try {
          await navigator.share(shareData);
          pushToast({
            tone: 'success',
            title: L({
              pt: 'Passe partilhado com sucesso',
              en: 'Pass shared successfully',
              fr: 'Passe partagé avec succès',
            }),
          });
          return;
        } catch (shareErr) {
          if ((shareErr as Error)?.name === 'AbortError') {
            return;
          }
          // Fall through to desktop WhatsApp + PNG download fallback
        }
      }

      // Desktop fallback: download crisp PNG + open WhatsApp Web/App with pre-filled invite text
      triggerFileDownload(asset.blob, 'passe-kudula.png');
      const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
      openExternalLinkSafely(waUrl);

      pushToast({
        tone: 'success',
        title: L({
          pt: 'WhatsApp aberto e imagem descarregada',
          en: 'WhatsApp opened & pass image downloaded',
          fr: 'WhatsApp ouvert et image téléchargée',
        }),
        description: L({
          pt: 'Anexa o ficheiro passe-kudula.png na tua conversa ou Estado do WhatsApp.',
          en: 'Attach passe-kudula.png to your WhatsApp chat or Status.',
          fr: 'Joignez passe-kudula.png à votre conversation ou Statut WhatsApp.',
        }),
      });
    } catch {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
      openExternalLinkSafely(waUrl);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrintPdf = () => {
    setPrintModeActive(true);
    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleCopyInviteLink = async () => {
    const ok = await copyTextToClipboard(inviteUrl);
    if (ok) {
      setCopiedLink(true);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Link copiado!',
          en: 'Invite link copied!',
          fr: 'Lien copié !',
        }),
        description: inviteUrl,
      });
      window.setTimeout(() => setCopiedLink(false), 2600);
    }
  };

  const handleResendEmailCopy = async () => {
    if (!user || busyAction) return;
    setBusyAction('email');
    try {
      const res = await kudulaApi.resendWelcomeCardEmail();
      setEmailSent(true);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Passe enviado para o teu e-mail',
          en: 'Member Pass sent to your email',
          fr: 'Passe envoyé à votre e-mail',
        }),
        description:
          res.data.mode === 'resend'
            ? L({
                pt: `Enviámos uma cópia do teu Passe Fundador para ${res.data.maskedEmail}.`,
                en: `We sent a copy of your Founder Pass to ${res.data.maskedEmail}.`,
                fr: `Une copie de votre Passe Fondateur a été envoyée à ${res.data.maskedEmail}.`,
              })
            : L({
                pt: `Envio registado para ${res.data.maskedEmail} (modo local de pré-visualização).`,
                en: `Delivery recorded for ${res.data.maskedEmail} (local preview mode).`,
                fr: `Envoi enregistré pour ${res.data.maskedEmail} (mode prévisualisation locale).`,
              }),
      });
    } catch (err) {
      pushToast({
        tone: 'warning',
        title: L({
          pt: 'Envio por e-mail indisponível agora',
          en: 'Email resend currently unavailable',
          fr: 'Envoi par e-mail indisponible pour le moment',
        }),
        description: getReadableApiError(
          err,
          L({
            pt: 'Podes pedir uma nova cópia por e-mail uma vez a cada 24 horas.',
            en: 'You can request a new email copy once every 24 hours.',
            fr: 'Vous pouvez demander une nouvelle copie par e-mail toutes les 24 heures.',
          }),
        ),
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (!isAuthenticated || !user || !memberPassOpen) {
    return null;
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kudula-member-pass-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#040915]/80 p-3 sm:p-5 backdrop-blur-md overflow-y-auto print:hidden"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            void closeMemberPass();
          }
        }}
      >
        <div className="relative my-auto w-full max-w-[700px] rounded-3xl border border-white/15 bg-gradient-to-b from-[#0E1729] via-[#0B1324] to-[#080F1D] p-4 sm:p-5 text-white shadow-[0_32px_90px_rgba(0,0,0,0.65)]">
          {/* Top ambient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 right-10 h-44 w-64 rounded-full bg-cyan-400/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 left-8 h-40 w-56 rounded-full bg-amber-400/12 blur-3xl"
          />

          {/* Modal Header */}
          <div className="relative flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                <span>
                  {L({
                    pt: `Inscrição Confirmada • Passe Fundador ${memberNumberFormatted}`,
                    en: `Membership Confirmed • Founder Pass ${memberNumberFormatted}`,
                    fr: `Inscription Confirmée • Passe Fondateur ${memberNumberFormatted}`,
                  })}
                </span>
              </div>
              <h2
                id="kudula-member-pass-title"
                className="text-lg sm:text-xl font-bold tracking-tight text-white leading-snug"
              >
                {L({
                  pt: 'Bem-vindo ao Círculo de Membros Fundadores da Kudula Learning Studio',
                  en: 'Welcome to the Kudula Learning Studio Founding Members Circle',
                  fr: 'Bienvenue dans le Cercle des Membres Fondateurs de Kudula Learning Studio',
                })}
              </h2>
              <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                {L({
                  pt: 'O teu Passe de Membro oficial já está activo. Partilha no WhatsApp ou convida colegas com o teu código exclusivo.',
                  en: 'Your official Member Pass is active. Share it on WhatsApp or invite peers with your personal code.',
                  fr: 'Votre Passe de Membre officiel est actif. Partagez-le sur WhatsApp ou invitez vos camarades.',
                })}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void closeMemberPass()}
              aria-label={L({ pt: 'Fechar Passe Kudula', en: 'Close Member Pass', fr: 'Fermer le Passe' })}
              className="shrink-0 rounded-xl border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Interactive 3D Bar */}
          <div className="relative mt-3 mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span>
                {L({
                  pt: 'Passe Holográfico Bi-direccional (3D Interactivo)',
                  en: 'Bi-Directional Holographic Pass (Interactive 3D)',
                  fr: 'Passe Holographique Bidirectionnel (3D Interactif)',
                })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setFlipped((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-400/12 px-3 py-1 font-mono text-[11px] font-semibold text-cyan-200 hover:bg-cyan-400/20 transition-colors cursor-pointer"
            >
              <RotateCw className={`h-3.5 w-3.5 transition-transform duration-500 ${flipped ? 'rotate-180' : ''}`} />
              <span>
                {flipped
                  ? L({
                      pt: 'Voltar à Frente do Passe',
                      en: 'Flip to Front',
                      fr: 'Voir le Recto',
                    })
                  : L({
                      pt: 'Girar Cartão (Ver QR & Convites)',
                      en: 'Flip Card (View QR & Invites)',
                      fr: 'Retourner (QR & Invitations)',
                    })}
              </span>
            </button>
          </div>

          {/* 3D Holographic Card Stage */}
          <div
            ref={cardStageRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={() => setFlipped((v) => !v)}
            role="button"
            tabIndex={0}
            aria-pressed={flipped}
            aria-label={L({
              pt: 'Passe de Membro Kudula — clique para girar entre frente e verso',
              en: 'Kudula Member Pass — click to flip between front and back',
              fr: 'Passe de Membre Kudula — cliquez pour retourner la carte',
            })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setFlipped((v) => !v);
              }
            }}
            className="kudula-perspective relative mx-auto w-full max-w-[580px] select-none cursor-pointer focus-visible:outline-none"
          >
            <div
              className="transition-transform duration-300 ease-out"
              style={{
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              <div
                className={`kudula-preserve-3d relative w-full min-h-[296px] sm:min-h-[308px] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  flipped ? 'kudula-rotate-y-180' : ''
                }`}
              >
                {/* ================= FRONT FACE ================= */}
                <div className="kudula-backface-hidden kudula-pass-border absolute inset-0 rounded-[24px] p-[2px] shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
                  <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[22px] bg-[linear-gradient(135deg,#091224_0%,#102542_54%,#06354E_100%)] p-4 sm:p-5">
                    {/* Mouse-tracking holographic specular glare */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-55 transition-opacity duration-300"
                      style={{
                        background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(245, 196, 81, 0.22), rgba(56, 189, 248, 0.14) 32%, transparent 65%)`,
                      }}
                    />
                    {/* Animated metallic shimmer */}
                    <div aria-hidden="true" className="kudula-pass-shimmer pointer-events-none absolute inset-0" />
                    {/* Subtle geometric grid */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-[0.07]"
                      style={{
                        backgroundImage:
                          'linear-gradient(to right, rgba(255,255,255,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.4) 1px, transparent 1px)',
                        backgroundSize: '28px 28px',
                      }}
                    />

                    {/* Front Top Row: Kudu Portrait + Brand + Metallic Gold EMV Chip */}
                    <div className="relative flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="relative h-12 w-12 sm:h-14 sm:w-14 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-300/75 bg-[#0F2442] shadow-[0_0_24px_rgba(245,196,81,0.3)]">
                          <img
                            src={KUDU_PORTRAIT_SRC}
                            alt="Tutor KUDU"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                              KUDULA
                            </span>
                            <span className="rounded-md border border-amber-300/45 bg-amber-300/15 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-amber-200">
                              VIP FUNDADOR
                            </span>
                          </div>
                          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300/90">
                            LEARNING STUDIO · PASSE OFICIAL
                          </p>
                        </div>
                      </div>

                      {/* Gold EMV Chip + Contactless Indicator */}
                      <div className="flex items-center gap-2 shrink-0">
                        <div
                          aria-hidden="true"
                          className="relative h-9 w-12 rounded-lg border border-amber-200/70 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 shadow-inner"
                        >
                          <div className="absolute inset-y-0 left-1/3 w-px bg-slate-900/40" />
                          <div className="absolute inset-y-0 right-1/3 w-px bg-slate-900/40" />
                          <div className="absolute inset-x-0 top-1/2 h-px bg-slate-900/40" />
                        </div>
                        <svg
                          viewBox="0 0 24 24"
                          className="h-5 w-5 text-cyan-200/80"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          aria-hidden="true"
                        >
                          <path d="M8.5 14.5a3.5 3.5 0 0 0 0-5" />
                          <path d="M12 17a7 7 0 0 0 0-10" />
                          <path d="M15.5 19.5a10.5 10.5 0 0 0 0-15" />
                        </svg>
                      </div>
                    </div>

                    {/* Front Center: Status + Holder Name & Institution */}
                    <div className="relative my-3 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
                          MEMBRO FUNDADOR • {memberNumberFormatted}
                        </span>
                        <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
                      </div>
                      <h3 className="truncate text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                        {user.name}
                      </h3>
                      <p className="truncate text-xs sm:text-sm font-medium text-sky-200/90">
                        {user.institution || 'Kudula Learning Studio'}
                        {user.courseOrFocus ? ` · ${user.courseOrFocus}` : ''}
                      </p>
                      <p className="pt-1 text-[11.5px] leading-relaxed text-slate-300/90 line-clamp-2">
                        {L({
                          pt: '“Estuda com o Tutor Kudu e citações verificadas directamente das tuas sebentas.”',
                          en: '“Study with Tutor Kudu and verified citations directly from your sources.”',
                          fr: '« Étudiez avec le Tuteur Kudu et des citations vérifiées issues de vos supports. »',
                        })}
                      </p>
                    </div>

                    {/* Front Bottom Metadata Strip */}
                    <div className="relative grid grid-cols-3 gap-2 rounded-2xl border border-white/12 bg-[#060E1D]/75 px-3.5 py-2.5 backdrop-blur-sm">
                      <div className="min-w-0">
                        <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                          {L({ pt: 'N.º DE MEMBRO', en: 'MEMBER NO.', fr: 'N° MEMBRE' })}
                        </p>
                        <p className="mt-0.5 font-mono text-sm sm:text-base font-bold text-amber-300 tabular-nums">
                          {memberNumberFormatted}
                        </p>
                      </div>
                      <div className="min-w-0 border-l border-white/10 pl-2.5">
                        <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                          {L({ pt: 'CÓDIGO CONVITE', en: 'INVITE CODE', fr: 'CODE INVITATION' })}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-sm sm:text-base font-bold text-cyan-300">
                          {referralCode}
                        </p>
                      </div>
                      <div className="min-w-0 border-l border-white/10 pl-2.5 text-right">
                        <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                          {L({ pt: 'MEMBRO DESDE', en: 'MEMBER SINCE', fr: 'MEMBRE DEPUIS' })}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-xs sm:text-sm font-semibold text-slate-100">
                          {memberSince}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ================= BACK FACE ================= */}
                <div className="kudula-backface-hidden kudula-rotate-y-180 kudula-pass-border absolute inset-0 rounded-[26px] p-[2px] shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
                  <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[24px] bg-[linear-gradient(145deg,#071021_0%,#0E203C_58%,#062A40_100%)] p-5 sm:p-6">
                    {/* Cryptographic Magnetic Header Strip */}
                    <div className="-mx-5 sm:-mx-6 -mt-5 sm:-mt-6 flex items-center justify-between border-b border-white/10 bg-[#050B16]/90 px-5 sm:px-6 py-3">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300">
                        KUDULA LEARNING STUDIO · {memberNumberFormatted}
                      </span>
                      <span className="font-mono text-[10px] text-cyan-300">
                        {referralCode}
                      </span>
                    </div>

                    {/* Back Body: Scannable SVG QR Code + Referral Tracker */}
                    <div className="my-3 grid grid-cols-1 sm:grid-cols-[152px_1fr] items-center gap-4">
                      <div className="mx-auto flex flex-col items-center">
                        <div className="rounded-2xl bg-white p-2.5 shadow-[0_0_28px_rgba(56,189,248,0.25)]">
                          <svg
                            viewBox={`-2 -2 ${qrMatrix.size + 4} ${qrMatrix.size + 4}`}
                            className="h-28 w-28 sm:h-32 sm:w-32"
                            shapeRendering="crispEdges"
                            role="img"
                            aria-label={`QR Code de convite Kudula ${referralCode}`}
                          >
                            <rect
                              x={-2}
                              y={-2}
                              width={qrMatrix.size + 4}
                              height={qrMatrix.size + 4}
                              fill="#FFFFFF"
                            />
                            <path d={qrMatrix.svgPath} fill="#091224" />
                          </svg>
                        </div>
                        <span className="mt-1.5 font-mono text-[9.5px] uppercase tracking-wider text-cyan-200/85">
                          {L({ pt: 'Lê com a câmara', en: 'Scan with camera', fr: 'Scanner avec caméra' })}
                        </span>
                      </div>

                      <div className="space-y-3 min-w-0">
                        <div className="rounded-xl border border-white/12 bg-white/[0.04] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                              <Users className="h-3.5 w-3.5 text-cyan-300" />
                              {L({
                                pt: 'Colegas convidados',
                                en: 'Invited peers',
                                fr: 'Camarades invités',
                              })}
                            </span>
                            <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                              {referralsCount} / {nextMilestone}
                            </span>
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-300 via-cyan-300 to-sky-400 transition-all duration-500"
                              style={{ width: `${Math.max(referralsCount > 0 ? 12 : 4, milestoneProgress)}%` }}
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] text-slate-300">
                            {referralsCount === 0
                              ? L({
                                  pt: 'Convida 3 colegas para desbloquear o selo Embaixador de Campus.',
                                  en: 'Invite 3 peers to unlock the Campus Ambassador badge.',
                                  fr: 'Invitez 3 camarades pour débloquer le badge Ambassadeur Campus.',
                                })
                              : L({
                                  pt: `${referralsCount} colega(s) já entraram com o teu passe. Continua a partilhar!`,
                                  en: `${referralsCount} peer(s) already joined with your pass. Keep sharing!`,
                                  fr: `${referralsCount} camarade(s) ont déjà rejoint via votre passe.`,
                                })}
                          </p>
                        </div>

                        <div className="rounded-xl border border-cyan-400/25 bg-[#061124]/80 px-3 py-2">
                          <p className="font-mono text-[9.5px] uppercase tracking-wider text-slate-400">
                            {L({
                              pt: 'Link pessoal de convite',
                              en: 'Personal invite link',
                              fr: 'Lien d’invitation personnel',
                            })}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-xs text-cyan-300">
                            {inviteUrl}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Back Footer Compliance Note */}
                    <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[10px] text-slate-400">
                      <span>Kudula Learning Studio · Nulongi · Protecção de Dados APD (Lei n.º 22/11)</span>
                      <span className="font-mono text-amber-200/90">QR · 100% Verificado</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Primary WhatsApp Share CTA (Green Prominent Button) */}
          <div className="relative mt-3.5 space-y-2">
            <button
              type="button"
              onClick={() => void handleWhatsAppShare()}
              disabled={busyAction !== null}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#25D366] hover:bg-[#1FB858] active:scale-[0.99] px-5 py-3 text-sm font-bold text-[#052E16] shadow-[0_10px_28px_rgba(37,211,102,0.3)] transition-all disabled:opacity-65 cursor-pointer"
            >
              {busyAction === 'whatsapp' ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <MessageCircle className="h-5 w-5 fill-current" />
              )}
              <span>
                {L({
                  pt: 'Enviar para o WhatsApp',
                  en: 'Share to WhatsApp',
                  fr: 'Envoyer sur WhatsApp',
                })}
              </span>
              <Share2 className="h-4 w-4 opacity-80" />
            </button>

            {/* 4 Direct Secondary Action Buttons (PNG, Print/PDF, Copy Link, Email Copy) */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleDownloadPng()}
                disabled={busyAction !== null}
                className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busyAction === 'download' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                )}
                <span className="truncate">
                  {L({
                    pt: 'Baixar Imagem (WhatsApp / Stories)',
                    en: 'Download Image (Stories)',
                    fr: 'Télécharger l’image (PNG)',
                  })}
                </span>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span className="truncate">
                  {L({
                    pt: 'Imprimir / Salvar PDF',
                    en: 'Print / Save PDF',
                    fr: 'Imprimer / Enregistrer PDF',
                  })}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyInviteLink()}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  copiedLink
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-white'
                }`}
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                )}
                <span className="truncate">
                  {copiedLink
                    ? L({
                        pt: 'Link copiado!',
                        en: 'Link copied!',
                        fr: 'Lien copié !',
                      })
                    : L({
                        pt: 'Copiar Link de Convite',
                        en: 'Copy Invite Link',
                        fr: 'Copier le lien d’invitation',
                      })}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleResendEmailCopy()}
                disabled={busyAction !== null || emailSent}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-65 cursor-pointer ${
                  emailSent
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-white'
                }`}
              >
                {busyAction === 'email' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300 shrink-0" />
                ) : emailSent ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                ) : (
                  <Mail className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                )}
                <span className="truncate">
                  {emailSent
                    ? L({
                        pt: 'Cópia enviada para o teu e-mail!',
                        en: 'Copy sent to your email!',
                        fr: 'Copie envoyée par e-mail !',
                      })
                    : L({
                        pt: 'Enviar Cópia para o Meu E-mail',
                        en: 'Send Copy to My Email',
                        fr: 'Envoyer une copie par e-mail',
                      })}
                </span>
              </button>
            </div>
          </div>

          {/* Footer Dismissal Bar */}
          <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
            <span>
              {L({
                pt: `Convites activos: ${referralsCount} · Podes reabrir este passe a qualquer momento em “O Meu Passe Kudu”.`,
                en: `Active invites: ${referralsCount} · Reopen anytime from “My Kudu Pass” in your profile menu.`,
                fr: `Invitations actives : ${referralsCount} · Rouvrez ce passe à tout moment via « Mon Passe Kudu ».`,
              })}
            </span>
            <button
              type="button"
              onClick={() => void closeMemberPass()}
              className="font-semibold text-cyan-300 hover:text-cyan-200 underline-offset-4 hover:underline cursor-pointer"
            >
              {L({
                pt: 'Ir para o Workspace',
                en: 'Continue to Workspace',
                fr: 'Aller au Workspace',
              })}
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Clean Printable / Save-as-PDF Member Pass Sheet (@media print only) */}
      <div
        id="kudula-printable-member-pass"
        className={printModeActive ? 'hidden print:block' : 'hidden print:block'}
      >
        <div
          style={{
            maxWidth: '640px',
            margin: '0 auto',
            padding: '28px',
            borderRadius: '20px',
            border: '2px solid #0B1C30',
            backgroundColor: '#0A1324',
            color: '#FFFFFF',
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <div style={{ fontSize: '20px', fontWeight: 800, letterSpacing: '-0.02em' }}>
                KUDULA LEARNING STUDIO
              </div>
              <div style={{ fontSize: '11px', color: '#67E8F9', fontFamily: 'monospace', marginTop: '2px' }}>
                PASSE OFICIAL DE MEMBRO FUNDADOR · {memberNumberFormatted}
              </div>
            </div>
            <div
              style={{
                padding: '6px 12px',
                borderRadius: '999px',
                border: '1px solid #F5C451',
                color: '#F5C451',
                fontFamily: 'monospace',
                fontSize: '12px',
                fontWeight: 700,
              }}
            >
              {referralCode}
            </div>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '10px', color: '#94A3B8', fontFamily: 'monospace', letterSpacing: '0.12em' }}>
              MEMBRO TITULAR
            </div>
            <div style={{ fontSize: '26px', fontWeight: 800, marginTop: '4px' }}>{user.name}</div>
            <div style={{ fontSize: '14px', color: '#BAE6FD', marginTop: '4px' }}>
              {user.institution || 'Kudula Learning Studio'}
              {user.courseOrFocus ? ` · ${user.courseOrFocus}` : ''}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '20px',
              padding: '16px',
              borderRadius: '14px',
              backgroundColor: '#11223E',
              border: '1px solid rgba(148,163,184,0.35)',
            }}
          >
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '11px', fontFamily: 'monospace', color: '#67E8F9', marginBottom: '6px' }}>
                CONVITE PESSOAL KUDULA
              </div>
              <div style={{ fontSize: '13px', lineHeight: 1.5, color: '#E2E8F0', marginBottom: '10px' }}>
                Estuda com o Tutor Kudu e citações verificadas directamente das tuas sebentas.
              </div>
              <div style={{ fontSize: '11px', fontFamily: 'monospace', color: '#F5C451', wordBreak: 'break-all' }}>
                {inviteUrl}
              </div>
              <div style={{ fontSize: '10px', color: '#94A3B8', marginTop: '8px' }}>
                Emitido em {memberSince} · N.º {memberNumberFormatted}
              </div>
            </div>
            <div style={{ backgroundColor: '#FFFFFF', padding: '10px', borderRadius: '12px' }}>
              <svg
                viewBox={`-2 -2 ${qrMatrix.size + 4} ${qrMatrix.size + 4}`}
                width="116"
                height="116"
                shapeRendering="crispEdges"
              >
                <rect x={-2} y={-2} width={qrMatrix.size + 4} height={qrMatrix.size + 4} fill="#FFFFFF" />
                <path d={qrMatrix.svgPath} fill="#091224" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

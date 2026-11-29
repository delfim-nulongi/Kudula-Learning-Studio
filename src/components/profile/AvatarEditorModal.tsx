import React, { useRef, useState } from 'react';
import { Camera, Loader2, Mail, Trash2, Upload, X } from 'lucide-react';
import { pickLocale } from '@/src/lib/i18n';
import { getReadableApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import { UserAvatar } from './UserAvatar';

interface AvatarEditorModalProps {
  open: boolean;
  onClose: () => void;
}

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_CLIENT_AVATAR_BYTES = 2 * 1024 * 1024;

export function AvatarEditorModal({ open, onClose }: AvatarEditorModalProps) {
  const { user, locale, uploadAvatar, removeAvatar, pushToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<'upload' | 'reset' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open || !user) return null;

  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrorMsg(
        L({
          pt: 'Formato não suportado. Escolha uma imagem PNG, JPG ou WebP.',
          en: 'Unsupported format. Please select a PNG, JPG, or WebP image.',
          fr: 'Format non pris en charge. Choisissez une image PNG, JPG ou WebP.',
        }),
      );
      return;
    }
    if (file.size > MAX_CLIENT_AVATAR_BYTES) {
      setErrorMsg(
        L({
          pt: 'A imagem excede o limite de 2 MB.',
          en: 'The image exceeds the 2 MB size limit.',
          fr: "L'image dépasse la limite de 2 Mo.",
        }),
      );
      return;
    }

    setBusy('upload');
    try {
      await uploadAvatar(file);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Foto de perfil actualizada',
          en: 'Profile photo updated',
          fr: 'Photo de profil mise à jour',
        }),
        description: L({
          pt: 'O seu novo avatar já está activo em toda a plataforma.',
          en: 'Your new avatar is now active across the platform.',
          fr: 'Votre nouvel avatar est désormais actif sur toute la plateforme.',
        }),
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        getReadableApiError(
          err,
          L({
            pt: 'Não foi possível guardar a fotografia de perfil.',
            en: 'Could not save the profile photo.',
            fr: "Impossible d'enregistrer la photo de profil.",
          }),
        ),
      );
    } finally {
      setBusy(null);
    }
  };

  const handleResetToEmailPhoto = async () => {
    setErrorMsg(null);
    setBusy('reset');
    try {
      await removeAvatar();
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Avatar reposto para a foto do e-mail',
          en: 'Avatar reset to registration email photo',
          fr: "Avatar réinitialisé à la photo de l'e-mail",
        }),
        description: L({
          pt: 'A plataforma voltou a usar a imagem associada ao seu e-mail de cadastro.',
          en: 'The platform now uses the photo linked to your registration email.',
          fr: "La plateforme utilise de nouveau la photo liée à votre e-mail d'inscription.",
        }),
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        getReadableApiError(
          err,
          L({
            pt: 'Não foi possível repor o avatar.',
            en: 'Could not reset avatar.',
            fr: "Impossible de réinitialiser l'avatar.",
          }),
        ),
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={L({
        pt: 'Alterar foto do perfil',
        en: 'Change profile photo',
        fr: 'Modifier la photo de profil',
      })}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-6 shadow-xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]">
              <Camera className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Foto do Avatar de Perfil',
                  en: 'Profile Avatar Photo',
                  fr: 'Photo de profil',
                })}
              </h3>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Mantém a foto do e-mail de cadastro ou carregue uma foto personalizada.',
                  en: 'Uses your registration email photo by default, or upload a custom photo.',
                  fr: "Utilise la photo de votre e-mail par défaut ou importez une photo personnalisée.",
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={L({ pt: 'Fechar', en: 'Close', fr: 'Fermer' })}
            className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-4 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
          <UserAvatar user={user} size="xl" rounded="xl" className="shadow-xs" />
          <div className="min-w-0 space-y-1">
            <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
              {user.name}
            </p>
            <p className="truncate text-xs text-[var(--color-text-secondary)] inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]" />
              <span className="truncate">{user.email}</span>
            </p>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              {user.avatarUrl
                ? L({
                    pt: 'Origem actual: Fotografia personalizada',
                    en: 'Current source: Custom uploaded photo',
                    fr: 'Source actuelle : Photo personnalisée',
                  })
                : L({
                    pt: 'Origem actual: Foto associada ao e-mail (com fallback para iniciais)',
                    en: 'Current source: Registration email photo (with initials fallback)',
                    fr: "Source actuelle : Photo liée à l'e-mail (avec initiales par défaut)",
                  })}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/10 px-3 py-2 text-xs text-[var(--color-status-error)]">
            {errorMsg}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {user.avatarUrl ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleResetToEmailPhoto()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] disabled:opacity-50 cursor-pointer"
            >
              {busy === 'reset' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              <span>
                {L({
                  pt: 'Usar foto do e-mail',
                  en: 'Use email photo',
                  fr: "Utiliser la photo de l'e-mail",
                })}
              </span>
            </button>
          ) : (
            <span className="text-[11px] text-[var(--color-text-muted)]">
              PNG, JPG, WebP · máx. 2 MB
            </span>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-xl border border-[var(--color-border-default)] px-3.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
            >
              {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] disabled:opacity-50 cursor-pointer"
            >
              {busy === 'upload' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>
                {L({
                  pt: 'Carregar nova foto',
                  en: 'Upload new photo',
                  fr: 'Importer une photo',
                })}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

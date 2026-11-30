import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import type { UserProfile } from '@/src/types/contracts';

export type UserAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface UserAvatarProps {
  user?: UserProfile | null;
  size?: UserAvatarSize;
  rounded?: 'lg' | 'xl' | 'full';
  className?: string;
}

const SIZE_MAP: Record<UserAvatarSize, { box: string; text: string; icon: string }> = {
  xs: { box: 'h-7 w-7', text: 'text-[11px]', icon: 'h-3.5 w-3.5' },
  sm: { box: 'h-8 w-8', text: 'text-xs', icon: 'h-4 w-4' },
  md: { box: 'h-9 w-9', text: 'text-xs', icon: 'h-4 w-4' },
  lg: { box: 'h-13 w-13', text: 'text-base', icon: 'h-5 w-5' },
  xl: { box: 'h-20 w-20', text: 'text-xl', icon: 'h-7 w-7' },
};

const RADIUS_MAP: Record<'lg' | 'xl' | 'full', string> = {
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  full: 'rounded-full',
};

export function computeUserInitials(name?: string | null): string {
  if (!name?.trim()) return 'KD';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * Unified User Profile Avatar across Kudula (AppHeader, NavigationRail, Settings).
 * Resolution cascade:
 * 1) Custom uploaded profile photo (`user.avatarUrl`)
 * 2) Email-linked profile photo (`user.emailAvatarUrl` via Gravatar hash of registration email)
 * 3) Crisp monogram initials fallback on Kudula Navy surface (zero broken images)
 */
function sanitizeSafeAvatarSrc(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Allow same-origin backend avatar endpoint only
  if (/^\/api\/v1\/avatars\/[a-zA-Z0-9._-]{1,120}$/.test(trimmed)) {
    return trimmed;
  }
  // Allow strict HTTPS Gravatar avatar URLs only (blocks javascript:, data:, arbitrary external hosts)
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'www.gravatar.com' &&
      parsed.pathname.startsWith('/avatar/')
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function UserAvatar({
  user,
  size = 'xs',
  rounded = 'lg',
  className = '',
}: UserAvatarProps) {
  const safeCustomAvatar = sanitizeSafeAvatarSrc(user?.avatarUrl);
  const safeEmailAvatar = sanitizeSafeAvatarSrc(user?.emailAvatarUrl);

  const [sourceStage, setSourceStage] = useState<'custom' | 'email' | 'initials'>(() => {
    if (safeCustomAvatar) return 'custom';
    if (safeEmailAvatar) return 'email';
    return 'initials';
  });

  useEffect(() => {
    if (safeCustomAvatar) {
      setSourceStage('custom');
    } else if (safeEmailAvatar) {
      setSourceStage('email');
    } else {
      setSourceStage('initials');
    }
  }, [safeCustomAvatar, safeEmailAvatar]);

  const tokens = SIZE_MAP[size];
  const radius = RADIUS_MAP[rounded];
  const initials = computeUserInitials(user?.name);

  const activeSrc =
    sourceStage === 'custom'
      ? safeCustomAvatar
      : sourceStage === 'email'
        ? safeEmailAvatar
        : null;

  const handleImgError = () => {
    if (sourceStage === 'custom' && user?.emailAvatarUrl) {
      setSourceStage('email');
    } else {
      setSourceStage('initials');
    }
  };

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[var(--color-bg-navy)] font-mono font-semibold text-white select-none ${tokens.box} ${tokens.text} ${radius} ${className}`}
    >
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={user?.name || 'Perfil'}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={handleImgError}
          className="h-full w-full object-cover object-center"
        />
      ) : user ? (
        initials
      ) : (
        <User className={tokens.icon} />
      )}
    </span>
  );
}

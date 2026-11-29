import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import { Button } from './Button';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: ModalProps) {
  const { t } = useApp();
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kd-modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full ${SIZE_MAP[size]} rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] shadow-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border-default)] px-5 py-4">
          <div className="min-w-0">
            <h3 id="kd-modal-title" className="text-base font-semibold text-[var(--color-text-primary)]">
              {title}
            </h3>
            {description && (
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{description}</p>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="px-5 py-4">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border-default)] px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

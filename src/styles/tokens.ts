/**
 * Kudula Design System v2.0 — Canonical Semantic Tokens & WCAG 2.2 Contrast Engine
 * Single source of truth for Epistemic Daylight (Light) and Midnight Focus (Dark).
 */

export interface ThemeTokenPalette {
  bgCanvas: string;
  bgCanvasAlt: string;
  bgSurface: string;
  bgElevated: string;
  bgSurfaceSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  borderDefault: string;
  borderStrong: string;
  actionPrimary: string;
  actionHover: string;
  actionText: string;
  accentCyan: string;
  accentCyanSoft: string;
  accentViolet: string;
  statusSuccess: string;
  statusWarning: string;
  statusError: string;
  statusInfo: string;
}

export const EPISTEMIC_DAYLIGHT: ThemeTokenPalette = {
  bgCanvas: '#F8F9FF',
  bgCanvasAlt: '#F1F5FD',
  bgSurface: '#FFFFFF',
  bgElevated: '#FFFFFF',
  bgSurfaceSubtle: '#EFF4FF',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  borderDefault: '#E2E8F0',
  borderStrong: '#CBD5E1',
  actionPrimary: '#2563EB',
  actionHover: '#1D4ED8',
  actionText: '#FFFFFF',
  accentCyan: '#0284C7',
  accentCyanSoft: '#0EA5E9',
  accentViolet: '#7C3AED',
  statusSuccess: '#059669',
  statusWarning: '#D97706',
  statusError: '#DC2626',
  statusInfo: '#0284C7',
};

export const MIDNIGHT_FOCUS: ThemeTokenPalette = {
  bgCanvas: '#090D16',
  bgCanvasAlt: '#0B0F19',
  bgSurface: '#111827',
  bgElevated: '#161E2E',
  bgSurfaceSubtle: '#1F293D',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  borderDefault: '#1E293B',
  borderStrong: '#334155',
  actionPrimary: '#3B82F6',
  actionHover: '#60A5FA',
  actionText: '#FFFFFF',
  accentCyan: '#38BDF8',
  accentCyanSoft: '#06B6D4',
  accentViolet: '#A855F7',
  statusSuccess: '#10B981',
  statusWarning: '#F59E0B',
  statusError: '#EF4444',
  statusInfo: '#38BDF8',
};

export interface ContrastAuditRow {
  id: string;
  label: string;
  lightFg: string;
  lightBg: string;
  darkFg: string;
  darkBg: string;
  lightRatio: number;
  darkRatio: number;
  lightGrade: 'AAA' | 'AA' | 'AA Large' | 'Fail';
  darkGrade: 'AAA' | 'AA' | 'AA Large' | 'Fail';
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean, 16);
  return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function calculateContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function classifyWcag(ratio: number): 'AAA' | 'AA' | 'AA Large' | 'Fail' {
  if (ratio >= 7.0) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3.0) return 'AA Large';
  return 'Fail';
}

export function buildContrastAuditMatrix(): ContrastAuditRow[] {
  const pairs: Array<{
    id: string;
    label: string;
    lightFg: string;
    lightBg: string;
    darkFg: string;
    darkBg: string;
  }> = [
    {
      id: 'primary-on-canvas',
      label: 'Texto Principal sobre Canvas',
      lightFg: EPISTEMIC_DAYLIGHT.textPrimary,
      lightBg: EPISTEMIC_DAYLIGHT.bgCanvas,
      darkFg: MIDNIGHT_FOCUS.textPrimary,
      darkBg: MIDNIGHT_FOCUS.bgCanvas,
    },
    {
      id: 'primary-on-surface',
      label: 'Texto Principal sobre Superfície',
      lightFg: EPISTEMIC_DAYLIGHT.textPrimary,
      lightBg: EPISTEMIC_DAYLIGHT.bgSurface,
      darkFg: MIDNIGHT_FOCUS.textPrimary,
      darkBg: MIDNIGHT_FOCUS.bgElevated,
    },
    {
      id: 'secondary-on-surface',
      label: 'Texto Secundário sobre Superfície',
      lightFg: EPISTEMIC_DAYLIGHT.textSecondary,
      lightBg: EPISTEMIC_DAYLIGHT.bgSurface,
      darkFg: MIDNIGHT_FOCUS.textSecondary,
      darkBg: MIDNIGHT_FOCUS.bgElevated,
    },
    {
      id: 'action-primary',
      label: 'Acção Primária (Texto sobre Botão)',
      lightFg: EPISTEMIC_DAYLIGHT.actionText,
      lightBg: EPISTEMIC_DAYLIGHT.actionPrimary,
      darkFg: MIDNIGHT_FOCUS.actionText,
      darkBg: MIDNIGHT_FOCUS.actionPrimary,
    },
    {
      id: 'cyan-accent',
      label: 'Acento Epistemológico (Ciano sobre Superfície)',
      lightFg: EPISTEMIC_DAYLIGHT.accentCyan,
      lightBg: EPISTEMIC_DAYLIGHT.bgSurface,
      darkFg: MIDNIGHT_FOCUS.accentCyan,
      darkBg: MIDNIGHT_FOCUS.bgElevated,
    },
    {
      id: 'status-success',
      label: 'Estado Verificado (Verde sobre Superfície)',
      lightFg: EPISTEMIC_DAYLIGHT.statusSuccess,
      lightBg: EPISTEMIC_DAYLIGHT.bgSurface,
      darkFg: MIDNIGHT_FOCUS.statusSuccess,
      darkBg: MIDNIGHT_FOCUS.bgElevated,
    },
    {
      id: 'status-error',
      label: 'Estado de Erro (Vermelho sobre Superfície)',
      lightFg: EPISTEMIC_DAYLIGHT.statusError,
      lightBg: EPISTEMIC_DAYLIGHT.bgSurface,
      darkFg: MIDNIGHT_FOCUS.statusError,
      darkBg: MIDNIGHT_FOCUS.bgElevated,
    },
  ];

  return pairs.map((pair) => {
    const lightRatio = calculateContrastRatio(pair.lightFg, pair.lightBg);
    const darkRatio = calculateContrastRatio(pair.darkFg, pair.darkBg);
    return {
      ...pair,
      lightRatio,
      darkRatio,
      lightGrade: classifyWcag(lightRatio),
      darkGrade: classifyWcag(darkRatio),
    };
  });
}

export function generateCssVariablesSnippet(): string {
  return `/* Kudula Design System v2.0 — Canonical Semantic Tokens */
:root {
  --color-bg-canvas: ${EPISTEMIC_DAYLIGHT.bgCanvas};
  --color-bg-surface: ${EPISTEMIC_DAYLIGHT.bgSurface};
  --color-bg-elevated: ${EPISTEMIC_DAYLIGHT.bgElevated};
  --color-bg-subtle: ${EPISTEMIC_DAYLIGHT.bgSurfaceSubtle};
  --color-text-primary: ${EPISTEMIC_DAYLIGHT.textPrimary};
  --color-text-secondary: ${EPISTEMIC_DAYLIGHT.textSecondary};
  --color-text-muted: ${EPISTEMIC_DAYLIGHT.textMuted};
  --color-border-default: ${EPISTEMIC_DAYLIGHT.borderDefault};
  --color-border-strong: ${EPISTEMIC_DAYLIGHT.borderStrong};
  --color-action-primary: ${EPISTEMIC_DAYLIGHT.actionPrimary};
  --color-action-hover: ${EPISTEMIC_DAYLIGHT.actionHover};
  --color-accent-cyan: ${EPISTEMIC_DAYLIGHT.accentCyan};
  --color-status-success: ${EPISTEMIC_DAYLIGHT.statusSuccess};
  --color-status-warning: ${EPISTEMIC_DAYLIGHT.statusWarning};
  --color-status-error: ${EPISTEMIC_DAYLIGHT.statusError};
  --color-status-info: ${EPISTEMIC_DAYLIGHT.statusInfo};
}

.dark {
  --color-bg-canvas: ${MIDNIGHT_FOCUS.bgCanvas};
  --color-bg-surface: ${MIDNIGHT_FOCUS.bgSurface};
  --color-bg-elevated: ${MIDNIGHT_FOCUS.bgElevated};
  --color-bg-subtle: ${MIDNIGHT_FOCUS.bgSurfaceSubtle};
  --color-text-primary: ${MIDNIGHT_FOCUS.textPrimary};
  --color-text-secondary: ${MIDNIGHT_FOCUS.textSecondary};
  --color-text-muted: ${MIDNIGHT_FOCUS.textMuted};
  --color-border-default: ${MIDNIGHT_FOCUS.borderDefault};
  --color-border-strong: ${MIDNIGHT_FOCUS.borderStrong};
  --color-action-primary: ${MIDNIGHT_FOCUS.actionPrimary};
  --color-action-hover: ${MIDNIGHT_FOCUS.actionHover};
  --color-accent-cyan: ${MIDNIGHT_FOCUS.accentCyan};
  --color-status-success: ${MIDNIGHT_FOCUS.statusSuccess};
  --color-status-warning: ${MIDNIGHT_FOCUS.statusWarning};
  --color-status-error: ${MIDNIGHT_FOCUS.statusError};
  --color-status-info: ${MIDNIGHT_FOCUS.statusInfo};
}`;
}

export function generateTailwindV4Snippet(): string {
  return `/* Kudula Design System v2.0 — Tailwind CSS v4 Theme Mapping */
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --font-display: "Plus Jakarta Sans", "Inter", system-ui, sans-serif;
  --font-sans: "Inter", system-ui, -apple-system, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;

  --color-kd-canvas: var(--color-bg-canvas);
  --color-kd-surface: var(--color-bg-surface);
  --color-kd-elevated: var(--color-bg-elevated);
  --color-kd-subtle: var(--color-bg-subtle);
  --color-kd-ink: var(--color-text-primary);
  --color-kd-ink-secondary: var(--color-text-secondary);
  --color-kd-border: var(--color-border-default);
  --color-kd-primary: var(--color-action-primary);
  --color-kd-cyan: var(--color-accent-cyan);
}`;
}

export function generateW3cTokensJson(): string {
  const payload = {
    $schema: 'https://tr.designtokens.org/format/',
    brand: 'Kudula (Nulongi)',
    version: '2.0.0',
    themes: {
      epistemicDaylight: {
        bg: {
          canvas: { $value: EPISTEMIC_DAYLIGHT.bgCanvas, $type: 'color' },
          surface: { $value: EPISTEMIC_DAYLIGHT.bgSurface, $type: 'color' },
          subtle: { $value: EPISTEMIC_DAYLIGHT.bgSurfaceSubtle, $type: 'color' },
        },
        text: {
          primary: { $value: EPISTEMIC_DAYLIGHT.textPrimary, $type: 'color' },
          secondary: { $value: EPISTEMIC_DAYLIGHT.textSecondary, $type: 'color' },
          muted: { $value: EPISTEMIC_DAYLIGHT.textMuted, $type: 'color' },
        },
        action: {
          primary: { $value: EPISTEMIC_DAYLIGHT.actionPrimary, $type: 'color' },
          hover: { $value: EPISTEMIC_DAYLIGHT.actionHover, $type: 'color' },
        },
        status: {
          success: { $value: EPISTEMIC_DAYLIGHT.statusSuccess, $type: 'color' },
          warning: { $value: EPISTEMIC_DAYLIGHT.statusWarning, $type: 'color' },
          error: { $value: EPISTEMIC_DAYLIGHT.statusError, $type: 'color' },
          info: { $value: EPISTEMIC_DAYLIGHT.statusInfo, $type: 'color' },
        },
      },
      midnightFocus: {
        bg: {
          canvas: { $value: MIDNIGHT_FOCUS.bgCanvas, $type: 'color' },
          surface: { $value: MIDNIGHT_FOCUS.bgSurface, $type: 'color' },
          elevated: { $value: MIDNIGHT_FOCUS.bgElevated, $type: 'color' },
          subtle: { $value: MIDNIGHT_FOCUS.bgSurfaceSubtle, $type: 'color' },
        },
        text: {
          primary: { $value: MIDNIGHT_FOCUS.textPrimary, $type: 'color' },
          secondary: { $value: MIDNIGHT_FOCUS.textSecondary, $type: 'color' },
          muted: { $value: MIDNIGHT_FOCUS.textMuted, $type: 'color' },
        },
        action: {
          primary: { $value: MIDNIGHT_FOCUS.actionPrimary, $type: 'color' },
          hover: { $value: MIDNIGHT_FOCUS.actionHover, $type: 'color' },
        },
        status: {
          success: { $value: MIDNIGHT_FOCUS.statusSuccess, $type: 'color' },
          warning: { $value: MIDNIGHT_FOCUS.statusWarning, $type: 'color' },
          error: { $value: MIDNIGHT_FOCUS.statusError, $type: 'color' },
          info: { $value: MIDNIGHT_FOCUS.statusInfo, $type: 'color' },
        },
      },
    },
  };
  return JSON.stringify(payload, null, 2);
}

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Columns2,
  Copy,
  Download,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { StatusBadge } from '@/src/components/ui/Badge';
import { BrandLogo } from '@/src/components/ui/BrandLogo';
import { Button } from '@/src/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { ExecutionTracker } from '@/src/components/ui/ExecutionTracker';
import { SourceCard } from '@/src/components/ui/SourceCard';
import { Tabs, type TabDefinition } from '@/src/components/ui/Tabs';
import { useApp } from '@/src/stores/appContext';
import {
  buildContrastAuditMatrix,
  EPISTEMIC_DAYLIGHT,
  generateCssVariablesSnippet,
  generateTailwindV4Snippet,
  generateW3cTokensJson,
  MIDNIGHT_FOCUS,
} from '@/src/styles/tokens';
import type { AsyncTask } from '@/src/types/contracts';

type ViewMode = 'split-50' | 'slider' | 'light-only' | 'dark-only';
type ExportTab = 'css' | 'tailwind' | 'w3c';

const SAMPLE_TRACKER_TASK: AsyncTask = {
  id: 'tsk_ds_sample',
  workspaceId: 'ws_kudula_core',
  title: 'Síntese estruturada de referências',
  kind: 'document_check',
  state: 'running',
  progress: 64,
  requiresApproval: false,
  steps: [
    { id: 's1', label: 'Validar metadados da fonte', status: 'done' },
    { id: 's2', label: 'Extrair citações verificáveis', status: 'active' },
    { id: 's3', label: 'Consolidar resumo no Estúdio', status: 'pending' },
  ],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function ThemeSpecimenSurface({ theme }: { theme: 'light' | 'dark' }) {
  const isDark = theme === 'dark';
  const palette = isDark ? MIDNIGHT_FOCUS : EPISTEMIC_DAYLIGHT;
  const swatches = [
    { name: 'canvas', hex: palette.bgCanvas },
    { name: 'surface', hex: palette.bgSurface },
    { name: 'text-pri', hex: palette.textPrimary },
    { name: 'primary', hex: palette.actionPrimary },
    { name: 'cyan', hex: palette.accentCyan },
    { name: 'success', hex: palette.statusSuccess },
  ];

  return (
    <div
      className={`${
        isDark ? 'kd-theme-dark' : 'kd-theme-light'
      } rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-5 text-[var(--color-text-primary)]`}
    >
      {/* Specimen Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-4">
        <div className="flex items-center gap-2.5">
          <BrandLogo variant="emblem" size="sm" forceTheme={theme} />
          <div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)]">
              {isDark ? 'Midnight Focus' : 'Epistemic Daylight'}
            </p>
            <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
              Base {palette.bgCanvas} · Texto {palette.textPrimary}
            </p>
          </div>
        </div>
        <StatusBadge
          status="verified"
          label={isDark ? 'Escuro Canónico' : 'Claro Canónico'}
        />
      </div>

      {/* Specimen 1: Source Card */}
      <div className="mt-4">
        <SourceCard
          referenceCode="DOC-014"
          title="Fundamentos de Sistemas Distribuídos e Consistência"
          excerpt="Análise comparativa de modelos de consenso tolerantes a falhas em redes académicas e aplicações críticas de larga escala."
          origin="Biblioteca Académica · Secção 3.2"
          status="verified"
          statusLabel="Fonte verificada"
          documentType="Artigo de Referência"
        />
      </div>

      {/* Specimen 2: Buttons & Badges */}
      <div className="mt-4 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] p-4">
        <p className="text-xs font-semibold text-[var(--color-text-primary)]">
          Acções e Estados Operacionais
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary">
            Acção Primária
          </Button>
          <Button size="sm" variant="secondary">
            Secundária
          </Button>
          <Button size="sm" variant="ghost">
            Terciária
          </Button>
          <Button size="sm" variant="destructive">
            Destrutiva
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusBadge status="verified" />
          <StatusBadge status="processing" />
          <StatusBadge status="needs_review" />
          <StatusBadge status="pending" />
          <StatusBadge status="failed" />
        </div>
      </div>

      {/* Specimen 3: AI Execution Tracker */}
      <div className="mt-4">
        <ExecutionTracker task={SAMPLE_TRACKER_TASK} />
      </div>

      {/* Specimen 4: Token Swatches */}
      <div className="mt-4 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] p-4">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
          Paleta Semântica · {isDark ? 'Midnight Focus' : 'Epistemic Daylight'}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {swatches.map((sw) => (
            <div
              key={sw.name}
              className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-1.5 text-center"
            >
              <div
                className="mx-auto h-7 w-full rounded-md border border-[var(--color-border-strong)]/40"
                style={{ backgroundColor: sw.hex }}
              />
              <p className="mt-1.5 font-mono text-[10px] font-semibold text-[var(--color-text-primary)]">
                {sw.hex}
              </p>
              <p className="truncate text-[10px] text-[var(--color-text-muted)]">{sw.name}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * SCR-210 — Comparador Bicanónico Light/Dark & Validador de Design System v2.0
 * Ferramenta interna de validação de temas (não é página de produto).
 */
export function ThemeComparatorView() {
  const { closeThemeValidator, pushToast } = useApp();
  const [viewMode, setViewMode] = useState<ViewMode>('split-50');
  const [sliderPercent, setSliderPercent] = useState(50);
  const [exportTab, setExportTab] = useState<ExportTab>('css');
  const [copied, setCopied] = useState(false);

  const contrastMatrix = useMemo(() => buildContrastAuditMatrix(), []);

  const codeSnippets: Record<ExportTab, { filename: string; mime: string; content: string }> =
    useMemo(
      () => ({
        css: {
          filename: 'kudula-tokens.css',
          mime: 'text/css',
          content: generateCssVariablesSnippet(),
        },
        tailwind: {
          filename: 'kudula-tailwind-v4.css',
          mime: 'text/css',
          content: generateTailwindV4Snippet(),
        },
        w3c: {
          filename: 'kudula-design-tokens.json',
          mime: 'application/json',
          content: generateW3cTokensJson(),
        },
      }),
      [],
    );

  const viewTabs: Array<TabDefinition<ViewMode>> = [
    { id: 'split-50', label: 'Dividido 50/50', icon: <Columns2 className="h-3.5 w-3.5" /> },
    { id: 'slider', label: 'Slider Split-View', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
    { id: 'light-only', label: 'Apenas Daylight', icon: <Sun className="h-3.5 w-3.5" /> },
    { id: 'dark-only', label: 'Apenas Midnight', icon: <Moon className="h-3.5 w-3.5" /> },
  ];

  const exportTabs: Array<TabDefinition<ExportTab>> = [
    { id: 'css', label: 'tokens.css (:root & .dark)' },
    { id: 'tailwind', label: 'Tailwind v4 Theme' },
    { id: 'w3c', label: 'design-tokens.json (W3C)' },
  ];

  const handleCopySnippet = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      pushToast({
        tone: 'success',
        title: 'Tokens copiados',
        description: `${label} copiado para a área de transferência.`,
      });
    } catch {
      pushToast({
        tone: 'warning',
        title: 'Cópia indisponível',
        description: 'Seleccione o código manualmente ou utilize a transferência de ficheiro.',
      });
    }
  };

  const handleDownload = (tab: ExportTab) => {
    const file = codeSnippets[tab];
    const blob = new Blob([file.content], { type: file.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.filename;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      tone: 'info',
      title: 'Ficheiro exportado',
      description: `Transferência iniciada: ${file.filename}`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
              onClick={closeThemeValidator}
            >
              Voltar
            </Button>
            <StatusBadge status="neutral" label="SCR-210 · Ferramenta de Validação" />
          </div>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            Comparador Bicanónico Light / Dark & Exportação de Tokens
          </h2>
          <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
            Referência visual para validar a paridade entre <strong>Epistemic Daylight</strong> e{' '}
            <strong>Midnight Focus</strong> sobre os componentes reais da Kudula, com auditoria
            WCAG 2.2 calculada em tempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            onClick={() => handleCopySnippet(codeSnippets.css.content, 'Variáveis CSS')}
          >
            Copiar Variáveis CSS
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => handleDownload('w3c')}
          >
            Exportar tokens.json (W3C)
          </Button>
        </div>
      </div>

      {/* Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={viewTabs}
          activeId={viewMode}
          onChange={setViewMode}
          ariaLabel="Modo de visualização do comparador Light e Dark"
          variant="segmented"
        />
        <span className="font-mono text-xs text-[var(--color-text-muted)]">
          Design System v2.0 · 2 Temas Canónicos
        </span>
      </div>

      {/* Live Comparison Area */}
      {viewMode === 'split-50' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <ThemeSpecimenSurface theme="light" />
          <ThemeSpecimenSurface theme="dark" />
        </div>
      )}

      {viewMode === 'light-only' && <ThemeSpecimenSurface theme="light" />}

      {viewMode === 'dark-only' && <ThemeSpecimenSurface theme="dark" />}

      {viewMode === 'slider' && (
        <Card>
          <CardHeader
            title="Comparação Interactiva por Sobreposição (Slider)"
            description="Arraste o controlo para inspeccionar a transição exacta de luminância e contraste entre os dois temas."
            action={
              <span className="font-mono text-xs font-medium text-[var(--color-accent-cyan)] tabular-nums">
                Daylight {sliderPercent}% / Midnight {100 - sliderPercent}%
              </span>
            }
          />
          <CardBody className="space-y-4">
            <div className="flex items-center gap-3">
              <Sun className="h-4 w-4 text-[var(--color-text-muted)] shrink-0" />
              <input
                type="range"
                min={10}
                max={90}
                value={sliderPercent}
                aria-label="Percentagem de visibilidade do tema claro"
                onChange={(e) => setSliderPercent(Number(e.target.value))}
                className="h-2 flex-1 accent-[var(--color-action-primary)] cursor-pointer"
              />
              <Moon className="h-4 w-4 text-[var(--color-text-muted)] shrink-0" />
            </div>

            <div className="relative overflow-hidden rounded-xl border border-[var(--color-border-strong)]">
              {/* Base Dark Layer */}
              <ThemeSpecimenSurface theme="dark" />

              {/* Clipped Light Overlay */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{ clipPath: `inset(0 ${100 - sliderPercent}% 0 0)` }}
              >
                <ThemeSpecimenSurface theme="light" />
              </div>

              {/* Divider Line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-[var(--color-action-primary)]"
                style={{ left: `${sliderPercent}%` }}
              />
            </div>
          </CardBody>
        </Card>
      )}

      {/* Token Exporter */}
      <Card>
        <CardHeader
          title="Exportação Canónica de Tokens"
          description="Código gerado directamente a partir do registo semântico activo da aplicação."
          action={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                onClick={() =>
                  handleCopySnippet(codeSnippets[exportTab].content, codeSnippets[exportTab].filename)
                }
              >
                Copiar Snippet
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => handleDownload(exportTab)}
              >
                Descarregar
              </Button>
            </div>
          }
        />
        <CardBody className="space-y-3">
          <Tabs
            tabs={exportTabs}
            activeId={exportTab}
            onChange={setExportTab}
            ariaLabel="Formato de exportação de tokens"
          />
          <pre className="max-h-72 overflow-auto rounded-xl border border-[var(--color-border-default)] bg-[#090D16] p-4 font-mono text-xs leading-relaxed text-slate-200">
            <code>{codeSnippets[exportTab].content}</code>
          </pre>
        </CardBody>
      </Card>

      {/* Real WCAG 2.2 Contrast Audit Matrix */}
      <Card>
        <CardHeader
          title="Auditoria de Acessibilidade e Contraste WCAG 2.2"
          description="Rácios de luminância relativa calculados matematicamente a partir dos valores hexadecimais activos em ambos os temas."
          action={<StatusBadge status="verified" label="WCAG 2.2 Verificado" />}
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/60 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                <th className="px-5 py-3">Elemento de Design</th>
                <th className="px-4 py-3">Light (Daylight)</th>
                <th className="px-4 py-3">Dark (Midnight)</th>
                <th className="px-4 py-3 text-right">Rácio Claro</th>
                <th className="px-4 py-3 text-right">Rácio Escuro</th>
                <th className="px-5 py-3 text-right">Conformidade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-default)]">
              {contrastMatrix.map((row) => (
                <tr key={row.id} className="hover:bg-[var(--color-bg-subtle)]/40">
                  <td className="px-5 py-3 font-medium text-[var(--color-text-primary)]">
                    {row.label}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[var(--color-text-secondary)]">
                    {row.lightFg} / {row.lightBg}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[var(--color-text-secondary)]">
                    {row.darkFg} / {row.darkBg}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--color-action-primary)] tabular-nums">
                    {row.lightRatio.toFixed(2)} : 1
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--color-accent-cyan)] tabular-nums">
                    {row.darkRatio.toFixed(2)} : 1
                  </td>
                  <td className="px-5 py-3 text-right">
                    <StatusBadge
                      status={
                        row.lightGrade === 'Fail' || row.darkGrade === 'Fail'
                          ? 'failed'
                          : 'verified'
                      }
                      label={`${row.lightGrade} / ${row.darkGrade}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

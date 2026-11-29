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
import { pickLocale } from '@/src/lib/i18n';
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

function ThemeSpecimenSurface({ theme }: { theme: 'light' | 'dark' }) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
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

  const sampleTask: AsyncTask = {
    id: 'tsk_ds_sample',
    workspaceId: 'ws_kudula_core',
    title: L({
      pt: 'Síntese estruturada de referências',
      en: 'Structured reference synthesis',
      fr: 'Synthèse structurée des références',
    }),
    kind: 'document_check',
    state: 'running',
    progress: 64,
    requiresApproval: false,
    steps: [
      {
        id: 's1',
        label: L({
          pt: 'Validar metadados da fonte',
          en: 'Validate source metadata',
          fr: 'Valider les métadonnées de la source',
        }),
        status: 'done',
      },
      {
        id: 's2',
        label: L({
          pt: 'Extrair citações verificáveis',
          en: 'Extract verifiable citations',
          fr: 'Extraire des citations vérifiables',
        }),
        status: 'active',
      },
      {
        id: 's3',
        label: L({
          pt: 'Consolidar resumo no Estúdio',
          en: 'Consolidate summary in Studio',
          fr: 'Consolider le résumé dans le Studio',
        }),
        status: 'pending',
      },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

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
              {L({ pt: 'Base', en: 'Base', fr: 'Base' })} {palette.bgCanvas} ·{' '}
              {L({ pt: 'Texto', en: 'Text', fr: 'Texte' })} {palette.textPrimary}
            </p>
          </div>
        </div>
        <StatusBadge
          status="verified"
          label={
            isDark
              ? L({ pt: 'Escuro Canónico', en: 'Canonical Dark', fr: 'Sombre Canonique' })
              : L({ pt: 'Claro Canónico', en: 'Canonical Light', fr: 'Clair Canonique' })
          }
        />
      </div>

      {/* Specimen 1: Source Card */}
      <div className="mt-4">
        <SourceCard
          referenceCode="DOC-014"
          title={L({
            pt: 'Fundamentos de Sistemas Distribuídos e Consistência',
            en: 'Fundamentals of Distributed Systems and Consistency',
            fr: 'Fondements des Systèmes Distribués et de la Cohérence',
          })}
          excerpt={L({
            pt: 'Análise comparativa de modelos de consenso tolerantes a falhas em redes académicas e aplicações críticas de larga escala.',
            en: 'Comparative analysis of fault-tolerant consensus models in academic networks and large-scale critical applications.',
            fr: 'Analyse comparative des modèles de consensus tolérants aux pannes dans les réseaux académiques et les applications critiques.',
          })}
          origin={L({
            pt: 'Biblioteca Académica · Secção 3.2',
            en: 'Academic Library · Section 3.2',
            fr: 'Bibliothèque Académique · Section 3.2',
          })}
          status="verified"
          statusLabel={L({
            pt: 'Fonte verificada',
            en: 'Verified source',
            fr: 'Source vérifiée',
          })}
          documentType={L({
            pt: 'Artigo de Referência',
            en: 'Reference Paper',
            fr: 'Article de Référence',
          })}
        />
      </div>

      {/* Specimen 2: Buttons & Badges */}
      <div className="mt-4 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] p-4">
        <p className="text-xs font-semibold text-[var(--color-text-primary)]">
          {L({
            pt: 'Acções e Estados Operacionais',
            en: 'Actions & Operational States',
            fr: 'Actions et États Opérationnels',
          })}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary">
            {L({ pt: 'Acção Primária', en: 'Primary Action', fr: 'Action Principale' })}
          </Button>
          <Button size="sm" variant="secondary">
            {L({ pt: 'Secundária', en: 'Secondary', fr: 'Secondaire' })}
          </Button>
          <Button size="sm" variant="ghost">
            {L({ pt: 'Terciária', en: 'Tertiary', fr: 'Tertiaire' })}
          </Button>
          <Button size="sm" variant="destructive">
            {L({ pt: 'Destrutiva', en: 'Destructive', fr: 'Destructive' })}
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
        <ExecutionTracker task={sampleTask} />
      </div>

      {/* Specimen 4: Token Swatches */}
      <div className="mt-4 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] p-4">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
          {L({
            pt: 'Paleta Semântica',
            en: 'Semantic Palette',
            fr: 'Palette Sémantique',
          })}{' '}
          · {isDark ? 'Midnight Focus' : 'Epistemic Daylight'}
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
  const { closeThemeValidator, pushToast, locale, t } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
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
    {
      id: 'split-50',
      label: L({ pt: 'Dividido 50/50', en: 'Split 50/50', fr: 'Divisé 50/50' }),
      icon: <Columns2 className="h-3.5 w-3.5" />,
    },
    {
      id: 'slider',
      label: L({ pt: 'Slider Split-View', en: 'Split-View Slider', fr: 'Curseur Split-View' }),
      icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
    },
    {
      id: 'light-only',
      label: L({ pt: 'Apenas Daylight', en: 'Daylight Only', fr: 'Daylight uniquement' }),
      icon: <Sun className="h-3.5 w-3.5" />,
    },
    {
      id: 'dark-only',
      label: L({ pt: 'Apenas Midnight', en: 'Midnight Only', fr: 'Midnight uniquement' }),
      icon: <Moon className="h-3.5 w-3.5" />,
    },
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
        title: L({ pt: 'Tokens copiados', en: 'Tokens copied', fr: 'Jetons copiés' }),
        description: L({
          pt: `${label} copiado para a área de transferência.`,
          en: `${label} copied to clipboard.`,
          fr: `${label} copié dans le presse-papiers.`,
        }),
      });
    } catch {
      pushToast({
        tone: 'warning',
        title: L({ pt: 'Cópia indisponível', en: 'Copy unavailable', fr: 'Copie indisponible' }),
        description: L({
          pt: 'Seleccione o código manualmente ou utilize a transferência de ficheiro.',
          en: 'Select the code manually or use the file download.',
          fr: 'Sélectionnez le code manuellement ou utilisez le téléchargement.',
        }),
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
      title: L({ pt: 'Ficheiro exportado', en: 'File exported', fr: 'Fichier exporté' }),
      description: L({
        pt: `Transferência iniciada: ${file.filename}`,
        en: `Download started: ${file.filename}`,
        fr: `Téléchargement démarré : ${file.filename}`,
      }),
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
              {t('common.back')}
            </Button>
            <StatusBadge
              status="neutral"
              label={L({
                pt: 'SCR-210 · Ferramenta de Validação',
                en: 'SCR-210 · Validation Tool',
                fr: 'SCR-210 · Outil de Validation',
              })}
            />
          </div>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Comparador Bicanónico Light / Dark & Exportação de Tokens',
              en: 'Bicanonical Light / Dark Comparator & Token Exporter',
              fr: 'Comparateur Bicanonique Clair / Sombre & Export de Jetons',
            })}
          </h2>
          <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
            {L({
              pt: 'Referência visual para validar a paridade entre Epistemic Daylight e Midnight Focus sobre os componentes reais da Kudula, com auditoria WCAG 2.2 calculada em tempo real.',
              en: 'Visual reference to validate parity between Epistemic Daylight and Midnight Focus across real Kudula components, with real-time WCAG 2.2 contrast auditing.',
              fr: 'Référence visuelle pour valider la parité entre Epistemic Daylight et Midnight Focus sur les composants réels de Kudula, avec audit de contraste WCAG 2.2 en temps réel.',
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            leftIcon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            onClick={() =>
              handleCopySnippet(
                codeSnippets.css.content,
                L({ pt: 'Variáveis CSS', en: 'CSS Variables', fr: 'Variables CSS' }),
              )
            }
          >
            {L({ pt: 'Copiar Variáveis CSS', en: 'Copy CSS Variables', fr: 'Copier les Variables CSS' })}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={() => handleDownload('w3c')}
          >
            {L({ pt: 'Exportar tokens.json (W3C)', en: 'Export tokens.json (W3C)', fr: 'Exporter tokens.json (W3C)' })}
          </Button>
        </div>
      </div>

      {/* Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={viewTabs}
          activeId={viewMode}
          onChange={setViewMode}
          ariaLabel={L({
            pt: 'Modo de visualização do comparador Light e Dark',
            en: 'Light and Dark comparator view mode',
            fr: 'Mode d’affichage du comparateur Clair et Sombre',
          })}
          variant="segmented"
        />
        <span className="font-mono text-xs text-[var(--color-text-muted)]">
          {L({
            pt: 'Design System v2.0 · 2 Temas Canónicos',
            en: 'Design System v2.0 · 2 Canonical Themes',
            fr: 'Design System v2.0 · 2 Thèmes Canoniques',
          })}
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
            title={L({
              pt: 'Comparação Interactiva por Sobreposição (Slider)',
              en: 'Interactive Overlay Comparison (Slider)',
              fr: 'Comparaison Interactive par Superposition (Curseur)',
            })}
            description={L({
              pt: 'Arraste o controlo para inspeccionar a transição exacta de luminância e contraste entre os dois temas.',
              en: 'Drag the handle to inspect the exact luminance and contrast transition between both themes.',
              fr: 'Faites glisser le curseur pour inspecter la transition exacte de luminance et de contraste entre les deux thèmes.',
            })}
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
                aria-label={L({
                  pt: 'Percentagem de visibilidade do tema claro',
                  en: 'Light theme visibility percentage',
                  fr: 'Pourcentage de visibilité du thème clair',
                })}
                onChange={(e) => setSliderPercent(Number(e.target.value))}
                className="h-2 flex-1 accent-[var(--color-action-primary)] cursor-pointer"
              />
              <Moon className="h-4 w-4 text-[var(--color-text-muted)] shrink-0" />
            </div>

            <div className="relative overflow-hidden rounded-xl border border-[var(--color-border-strong)]">
              <ThemeSpecimenSurface theme="dark" />
              <div
                className="pointer-events-none absolute inset-0"
                style={{ clipPath: `inset(0 ${100 - sliderPercent}% 0 0)` }}
              >
                <ThemeSpecimenSurface theme="light" />
              </div>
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
          title={L({
            pt: 'Exportação Canónica de Tokens',
            en: 'Canonical Token Export',
            fr: 'Export Canonique des Jetons',
          })}
          description={L({
            pt: 'Código gerado directamente a partir do registo semântico activo da aplicação.',
            en: 'Code generated directly from the active semantic registry of the application.',
            fr: "Code généré directement à partir du registre sémantique actif de l'application.",
          })}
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
                {L({ pt: 'Copiar Snippet', en: 'Copy Snippet', fr: 'Copier le snippet' })}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => handleDownload(exportTab)}
              >
                {t('common.download')}
              </Button>
            </div>
          }
        />
        <CardBody className="space-y-3">
          <Tabs
            tabs={exportTabs}
            activeId={exportTab}
            onChange={setExportTab}
            ariaLabel={L({
              pt: 'Formato de exportação de tokens',
              en: 'Token export format',
              fr: "Format d'exportation des jetons",
            })}
          />
          <pre className="max-h-72 overflow-auto rounded-xl border border-[var(--color-border-default)] bg-[#090D16] p-4 font-mono text-xs leading-relaxed text-slate-200">
            <code>{codeSnippets[exportTab].content}</code>
          </pre>
        </CardBody>
      </Card>

      {/* Real WCAG 2.2 Contrast Audit Matrix */}
      <Card>
        <CardHeader
          title={L({
            pt: 'Auditoria de Acessibilidade e Contraste WCAG 2.2',
            en: 'WCAG 2.2 Accessibility & Contrast Audit',
            fr: 'Audit d’Accessibilité et de Contraste WCAG 2.2',
          })}
          description={L({
            pt: 'Rácios de luminância relativa calculados matematicamente a partir dos valores hexadecimais activos em ambos os temas.',
            en: 'Relative luminance ratios calculated mathematically from the active hex values in both themes.',
            fr: 'Ratios de luminance relative calculés mathématiquement à partir des valeurs hexadécimales actives dans les deux thèmes.',
          })}
          action={
            <StatusBadge
              status="verified"
              label={L({ pt: 'WCAG 2.2 Verificado', en: 'WCAG 2.2 Verified', fr: 'WCAG 2.2 Vérifié' })}
            />
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/60 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                <th className="px-5 py-3">
                  {L({ pt: 'Elemento de Design', en: 'Design Element', fr: 'Élément de Design' })}
                </th>
                <th className="px-4 py-3">Light (Daylight)</th>
                <th className="px-4 py-3">Dark (Midnight)</th>
                <th className="px-4 py-3 text-right">
                  {L({ pt: 'Rácio Claro', en: 'Light Ratio', fr: 'Ratio Clair' })}
                </th>
                <th className="px-4 py-3 text-right">
                  {L({ pt: 'Rácio Escuro', en: 'Dark Ratio', fr: 'Ratio Sombre' })}
                </th>
                <th className="px-5 py-3 text-right">
                  {L({ pt: 'Conformidade', en: 'Compliance', fr: 'Conformité' })}
                </th>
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

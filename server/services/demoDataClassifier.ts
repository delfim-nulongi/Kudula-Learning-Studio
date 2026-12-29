/**
 * Kudula Learning Studio — Canonical Demo & Automated Test Data Classifier
 *
 * Centralizes real vs. demo/test account and organization classification across
 * the Admin Console, KPIs, telemetry exports, B2B Command Center, and E2E registration.
 *
 * SAFETY GUARANTEE:
 * Real user accounts (e.g., personal `@gmail.com` accounts with random IDs and `isDemo = false`)
 * are NEVER classified as demo/test.
 */

export type AdminAccountScope = 'real' | 'demo' | 'all';

export const DEMO_TEST_EMAIL_DOMAINS = [
  '@kudula.ao',
  '@demo.kudula.ao',
  '@test.kudula.ao',
  '@preview.kudula.local',
  '@twtwins.ao',
  '@fec.uan.ao',
  '@estudante.uan.ao',
] as const;

export const LEGACY_DEMO_SEED_EMAILS = new Set<string>([
  'reitoria@uan.ao',
  'coordenador.financas@uan.ao',
  'orientador.financas@uan.ao',
  'claudia.ndala@uan.ao',
  'mateus.kiala@uan.ao',
  'diag@kudula.ao',
]);

export const DEMO_SEED_USER_ID_PREFIXES = ['usr_uan_', 'usr_tw_'] as const;

export const AUTOMATED_TEST_EMAIL_PATTERNS: readonly RegExp[] = [
  /^g9\.student/i,
  /^smoke\.verify/i,
  /^compliance_/i,
  /^gestor\.\d+@/i,
  /^diag@kudula\.ao$/i,
];

export const KNOWN_DEMO_ORG_IDS = new Set<string>([
  '11111111-1111-4111-8111-111111111101', // TW.TWINS
  '11111111-1111-4111-8111-111111111102', // Instituto Superior Kudula
  '11111111-1111-4111-8111-111111111103', // UAN — Faculdade de Economia
]);

export const KNOWN_DEMO_ORG_SLUGS = new Set<string>([
  'tw-twins',
  'instituto-superior-kudula',
  'uan-faculdade-economia',
]);

export const KNOWN_DEMO_ORG_NAMES = new Set<string>([
  'tw.twins',
  'instituto superior kudula',
  'uan — faculdade de economia',
]);

export interface DemoUserCandidate {
  id?: string | null;
  email?: string | null;
  isDemo?: boolean | null;
}

export interface DemoOrganizationCandidate {
  id?: string | null;
  name?: string | null;
  slug?: string | null;
  isDemo?: boolean | null;
}

export function normalizeAdminScope(
  scopeRaw?: string | null,
  includeTestRaw?: string | boolean | null,
): AdminAccountScope {
  const normalized = (scopeRaw ?? '').trim().toLowerCase();
  if (normalized === 'real' || normalized === 'demo' || normalized === 'all') {
    return normalized;
  }
  if (includeTestRaw === true || includeTestRaw === 'true' || includeTestRaw === '1') {
    return 'all';
  }
  return 'real';
}

export function isDemoOrTestUser(candidate: DemoUserCandidate): boolean {
  if (candidate.isDemo === true) return true;

  const id = (candidate.id ?? '').trim().toLowerCase();
  if (id && DEMO_SEED_USER_ID_PREFIXES.some((prefix) => id.startsWith(prefix))) {
    return true;
  }

  const email = (candidate.email ?? '').trim().toLowerCase();
  if (!email) return false;

  if (LEGACY_DEMO_SEED_EMAILS.has(email)) {
    return true;
  }

  if (DEMO_TEST_EMAIL_DOMAINS.some((domain) => email.endsWith(domain))) {
    return true;
  }

  if (AUTOMATED_TEST_EMAIL_PATTERNS.some((pattern) => pattern.test(email))) {
    return true;
  }

  return false;
}

export function isDemoOrTestOrganization(candidate: DemoOrganizationCandidate): boolean {
  if (candidate.isDemo === true) return true;

  const id = (candidate.id ?? '').trim().toLowerCase();
  if (id && KNOWN_DEMO_ORG_IDS.has(id)) return true;

  const slug = (candidate.slug ?? '').trim().toLowerCase();
  if (slug && (KNOWN_DEMO_ORG_SLUGS.has(slug) || slug.startsWith('demo-'))) {
    return true;
  }

  const name = (candidate.name ?? '').trim().toLowerCase();
  if (name) {
    if (name.startsWith('[demo]')) return true;
    if (KNOWN_DEMO_ORG_NAMES.has(name)) return true;
  }

  return false;
}

export function matchesAdminUserScope(
  candidate: DemoUserCandidate,
  scope: AdminAccountScope,
): boolean {
  if (scope === 'all') return true;
  const isDemo = isDemoOrTestUser(candidate);
  return scope === 'demo' ? isDemo : !isDemo;
}

export function matchesAdminOrgScope(
  candidate: DemoOrganizationCandidate,
  scope: AdminAccountScope,
): boolean {
  if (scope === 'all') return true;
  const isDemo = isDemoOrTestOrganization(candidate);
  return scope === 'demo' ? isDemo : !isDemo;
}

/**
 * Determines whether a newly registered account should automatically be tagged
 * with `is_demo = true` and a 24h TTL (`expires_at`) to shield production data
 * from Playwright / Quality Gate G9 / smoke runs.
 */
export function shouldAutoMarkRegistrationAsDemoTest(input: {
  email: string;
  e2eDemoHeader?: boolean;
}): { isDemo: boolean; expiresAt: string | null } {
  const email = input.email.trim().toLowerCase();

  const matchesAutomatedPattern =
    AUTOMATED_TEST_EMAIL_PATTERNS.some((pattern) => pattern.test(email)) ||
    email.endsWith('@test.kudula.ao') ||
    email.endsWith('@demo.kudula.ao') ||
    email.endsWith('@preview.kudula.local');

  const isExplicitE2eDemo =
    Boolean(input.e2eDemoHeader) &&
    (email.endsWith('@kudula.ao') ||
      email.endsWith('@test.kudula.ao') ||
      email.endsWith('@demo.kudula.ao') ||
      email.endsWith('@preview.kudula.local'));

  if (matchesAutomatedPattern || isExplicitE2eDemo) {
    return {
      isDemo: true,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    };
  }

  return {
    isDemo: false,
    expiresAt: null,
  };
}

/**
 * Builds a PostgreSQL boolean expression evaluating whether a `public.users` row
 * belongs to demo/test data.
 *
 * When `includeIsDemoColumn` is false (graceful fallback prior to migration 015),
 * evaluates ID prefixes, test/demo domains, and script regexes only.
 */
export function buildDemoUserSqlCondition(
  alias = '',
  options: { includeIsDemoColumn?: boolean } = {},
): string {
  const prefix = alias ? `${alias}.` : '';
  const includeIsDemoColumn = options.includeIsDemoColumn ?? true;
  const parts: string[] = [];

  if (includeIsDemoColumn) {
    parts.push(`COALESCE(${prefix}is_demo, FALSE) = TRUE`);
  }

  parts.push(
    `${prefix}id LIKE 'usr_uan_%'`,
    `${prefix}id LIKE 'usr_tw_%'`,
    `LOWER(${prefix}email) LIKE '%@kudula.ao'`,
    `LOWER(${prefix}email) LIKE '%@demo.kudula.ao'`,
    `LOWER(${prefix}email) LIKE '%@test.kudula.ao'`,
    `LOWER(${prefix}email) LIKE '%@preview.kudula.local'`,
    `LOWER(${prefix}email) LIKE '%@twtwins.ao'`,
    `LOWER(${prefix}email) LIKE '%@fec.uan.ao'`,
    `LOWER(${prefix}email) LIKE '%@estudante.uan.ao'`,
    `LOWER(${prefix}email) IN (
      'reitoria@uan.ao',
      'coordenador.financas@uan.ao',
      'orientador.financas@uan.ao',
      'claudia.ndala@uan.ao',
      'mateus.kiala@uan.ao',
      'diag@kudula.ao'
    )`,
    `LOWER(${prefix}email) ~ '^(g9\\.student|smoke\\.verify|compliance_|gestor\\.[0-9]+@)'`,
  );

  return `(${parts.join(' OR ')})`;
}

export function buildUserScopeWhereClause(
  scope: AdminAccountScope,
  alias = '',
  options: { includeIsDemoColumn?: boolean } = {},
): string {
  if (scope === 'all') return 'TRUE';
  const demoExpr = buildDemoUserSqlCondition(alias, options);
  return scope === 'demo' ? demoExpr : `NOT ${demoExpr}`;
}

export function isMissingDemoColumnError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string; details?: string; hint?: string };
  const code = String(e.code ?? '').toUpperCase();
  const combined = `${e.message ?? ''} ${e.details ?? ''} ${e.hint ?? ''}`.toLowerCase();
  if (code === '42703' || code === 'PGRST204') {
    return combined.includes('is_demo') || combined.includes('expires_at');
  }
  return (
    (combined.includes('is_demo') || combined.includes('expires_at')) &&
    (combined.includes('does not exist') || combined.includes('schema cache'))
  );
}

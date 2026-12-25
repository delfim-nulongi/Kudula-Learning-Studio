/**
 * Kudula PostgreSQL + pgvector Connection Manager (Supabase / Cloud SQL compatible)
 *
 * Uses process.env.DATABASE_URL exclusively on the server, automatically enables SSL
 * for external hosts (such as Supabase direct or Supavisor pooler endpoints),
 * activates the pgvector extension, and runs the unified idempotent schema at startup.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const EMBEDDING_DIMENSIONS = 768;

let pool: Pool | null = null;
let databaseReady = false;
let pgvectorEnabled = false;
let lastInitError: string | null = null;

function resolveDatabaseUrl(): string | null {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw || raw === 'MY_DATABASE_URL') return null;
  return raw;
}

function shouldUseSsl(connectionString: string): boolean | { rejectUnauthorized: boolean } {
  try {
    const parsed = new URL(connectionString);
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    if (sslMode === 'disable') return false;
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (isLocal && !sslMode) return false;
    // External PostgreSQL (e.g. Supabase *.supabase.co / *.pooler.supabase.com) requires TLS
    return { rejectUnauthorized: false };
  } catch {
    return { rejectUnauthorized: false };
  }
}

function sanitizeConnectionStringForPg(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    // Avoid pg-connection-string overriding our explicit SSL config with strict CA verification
    if (parsed.searchParams.has('sslmode') && parsed.searchParams.get('sslmode') !== 'disable') {
      parsed.searchParams.delete('sslmode');
    }
    return parsed.toString();
  } catch {
    return connectionString;
  }
}

export function isDatabaseConfigured(): boolean {
  return resolveDatabaseUrl() !== null;
}

export function isDatabaseReady(): boolean {
  return databaseReady && pool !== null;
}

export function getDatabaseStatus(): {
  configured: boolean;
  ready: boolean;
  pgvectorEnabled: boolean;
  error: string | null;
} {
  return {
    configured: isDatabaseConfigured(),
    ready: databaseReady,
    pgvectorEnabled,
    error: lastInitError,
  };
}

/**
 * Performs an active lightweight connectivity check against PostgreSQL (`SELECT 1`).
 * Never returns connection strings or credentials.
 */
export async function pingDatabase(timeoutMs = 5_000): Promise<{
  configured: boolean;
  status: 'ok' | 'unconfigured' | 'error';
  latencyMs: number;
  pgvectorEnabled: boolean;
  detail?: string;
}> {
  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      status: 'unconfigured',
      latencyMs: 0,
      pgvectorEnabled: false,
    };
  }

  const activePool = getPool();
  if (!activePool) {
    return {
      configured: true,
      status: 'error',
      latencyMs: 0,
      pgvectorEnabled,
      detail: 'Pool de ligações PostgreSQL indisponível.',
    };
  }

  const startedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      activePool.query('SELECT 1 AS ok'),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('PostgreSQL health check timeout')), timeoutMs);
      }),
    ]);
    return {
      configured: true,
      status: 'ok',
      latencyMs: Date.now() - startedAt,
      pgvectorEnabled,
    };
  } catch (err) {
    return {
      configured: true,
      status: 'error',
      latencyMs: Date.now() - startedAt,
      pgvectorEnabled,
      detail: err instanceof Error ? err.message.slice(0, 120) : 'Falha na ligação PostgreSQL.',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function getPool(): Pool | null {
  if (pool) return pool;
  const rawUrl = resolveDatabaseUrl();
  if (!rawUrl) return null;

  const ssl = shouldUseSsl(rawUrl);
  const connectionString = sanitizeConnectionStringForPg(rawUrl);

  pool = new Pool({
    connectionString,
    ssl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
  });

  pool.on('error', (err) => {
    console.warn('[Kudula PostgreSQL] Idle client error:', err.message);
  });

  return pool;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('DATABASE_URL não configurada no servidor.');
  }
  return activePool.query<T>(text, params);
}

export async function withDbTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('DATABASE_URL não configurada no servidor.');
  }
  const client = await activePool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore secondary rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Formats a validated numeric embedding array into a pgvector literal string "[v1,v2,...]".
 * Returns null if the vector is empty or does not match EMBEDDING_DIMENSIONS.
 */
export function formatPgVector(values: number[] | null | undefined): string | null {
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) {
    return null;
  }
  const safeParts: string[] = new Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const n = values[i];
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      return null;
    }
    safeParts[i] = Number(n.toFixed(7)).toString();
  }
  return `[${safeParts.join(',')}]`;
}

/**
 * Connects to PostgreSQL, ensures pgvector is activated, and executes the unified schema DDL.
 */
export async function initializeDatabaseSchema(): Promise<{
  connected: boolean;
  pgvectorEnabled: boolean;
  tablesReady: boolean;
  error?: string;
}> {
  const activePool = getPool();
  if (!activePool) {
    databaseReady = false;
    pgvectorEnabled = false;
    lastInitError = 'DATABASE_URL não configurada.';
    console.warn('[Kudula PostgreSQL] DATABASE_URL não definida; persistência em base de dados inactiva.');
    return {
      connected: false,
      pgvectorEnabled: false,
      tablesReady: false,
      error: lastInitError,
    };
  }

  try {
    // 1. Validate connection
    await activePool.query('SELECT 1');

    // 2. Ensure pgvector extension is enabled before creating vector columns
    await activePool.query('CREATE EXTENSION IF NOT EXISTS vector;');
    pgvectorEnabled = true;

    // 3. Execute unified idempotent schema (includes 001_courses_schema & 002_active_learning_schema)
    const schemaPath = path.resolve(__dirname, 'migrations', '000_unified_schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await activePool.query(schemaSql);

    // 4. Execute Welcome Member Pass & Viral Referral migration (003_welcome_member_pass.sql)
    const memberPassMigrationPath = path.resolve(
      __dirname,
      'migrations',
      '003_welcome_member_pass.sql',
    );
    if (fs.existsSync(memberPassMigrationPath)) {
      const memberPassSql = fs.readFileSync(memberPassMigrationPath, 'utf8');
      await activePool.query(memberPassSql);
    }

    // 5. Execute Local Monetization & Multicaixa Express migration (004_monetization_multicaixa.sql)
    const monetizationMigrationPath = path.resolve(
      __dirname,
      'migrations',
      '004_monetization_multicaixa.sql',
    );
    if (fs.existsSync(monetizationMigrationPath)) {
      const monetizationSql = fs.readFileSync(monetizationMigrationPath, 'utf8');
      await activePool.query(monetizationSql);
    }

    // 6. Execute Admin Console & User Subscriptions migration (005_admin_console_subscriptions.sql)
    const adminSubscriptionsMigrationPath = path.resolve(
      __dirname,
      'migrations',
      '005_admin_console_subscriptions.sql',
    );
    if (fs.existsSync(adminSubscriptionsMigrationPath)) {
      const adminSubscriptionsSql = fs.readFileSync(adminSubscriptionsMigrationPath, 'utf8');
      await activePool.query(adminSubscriptionsSql);
    }

    // 7. Execute Unlimited Plans & Immutable Admin Audit Logs migration (006_admin_unlimited_and_audit_logs.sql)
    const adminAuditMigrationPath = path.resolve(
      __dirname,
      'migrations',
      '006_admin_unlimited_and_audit_logs.sql',
    );
    if (fs.existsSync(adminAuditMigrationPath)) {
      const adminAuditSql = fs.readFileSync(adminAuditMigrationPath, 'utf8');
      await activePool.query(adminAuditSql);
    }

    // 8. Execute Persistent Onboarding State migration (007_onboarding_persistence.sql)
    const onboardingMigrationPath = path.resolve(
      __dirname,
      'migrations',
      '007_onboarding_persistence.sql',
    );
    if (fs.existsSync(onboardingMigrationPath)) {
      const onboardingSql = fs.readFileSync(onboardingMigrationPath, 'utf8');
      await activePool.query(onboardingSql);
    }

    // 9. Execute Prepaid Plan Cycles & Zero-Debt Auto-Downgrade migration (008_prepaid_plan_cycles.sql)
    const prepaidCyclesMigrationPath = path.resolve(
      __dirname,
      'migrations',
      '008_prepaid_plan_cycles.sql',
    );
    if (fs.existsSync(prepaidCyclesMigrationPath)) {
      const prepaidCyclesSql = fs.readFileSync(prepaidCyclesMigrationPath, 'utf8');
      await activePool.query(prepaidCyclesSql);
    }

    // 10. Execute Institutional / Corporate Panel Phase 1 migration (009_institutional_panel_phase1.sql)
    const institutionalMigrationPath = path.resolve(
      __dirname,
      'migrations',
      '009_institutional_panel_phase1.sql',
    );
    if (fs.existsSync(institutionalMigrationPath)) {
      const institutionalSql = fs.readFileSync(institutionalMigrationPath, 'utf8');
      await activePool.query(institutionalSql);
    }

    databaseReady = true;
    lastInitError = null;
    console.log('[Kudula PostgreSQL] Ligação Supabase/PostgreSQL activa, extensão pgvector habilitada e schema unificado aplicado.');
    return {
      connected: true,
      pgvectorEnabled: true,
      tablesReady: true,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro desconhecido ao inicializar PostgreSQL.';
    databaseReady = false;
    lastInitError = msg;
    console.error('[Kudula PostgreSQL] Falha ao inicializar ligação/schema:', msg);
    return {
      connected: false,
      pgvectorEnabled,
      tablesReady: false,
      error: msg,
    };
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    const closing = pool;
    pool = null;
    databaseReady = false;
    await closing.end();
  }
}

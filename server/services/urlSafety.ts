/**
 * Kudula Outbound URL & SSRF Safety Validator
 *
 * Blocks server-side requests targeting loopback, RFC1918 private networks,
 * link-local / cloud instance metadata endpoints (169.254.169.254, metadata.google.internal),
 * CGNAT, and private IPv6 ranges.
 */
import net from 'node:net';
import { ApiProblemError } from '../middleware/errorHandler.ts';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
  'instance-data',
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 ("this" network)
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local fc00::/7
  if (/^fe[89ab]/i.test(lower)) return true; // Link-local fe80::/10
  if (lower.startsWith('ff')) return true; // Multicast
  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIpv4(mapped);
    }
    return true;
  }
  return false;
}

export function isBlockedNetworkHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) return isPrivateOrReservedIpv4(host);
  if (ipVersion === 6) return isPrivateOrReservedIpv6(host);

  // Reject decimal/octal/hex obfuscated IPv4 literals (e.g. 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return true;

  return false;
}

export interface SafeExternalUrlOptions {
  allowedHosts?: string[];
  allowedHostSuffixes?: string[];
  allowLocalHttpInDev?: boolean;
}

/**
 * Parses and validates an external URL for outbound requests.
 * Throws ApiProblemError (400) if the URL uses an unsafe protocol, targets internal/cloud metadata
 * addresses, embeds credentials, or falls outside an explicit host allowlist.
 */
export function assertSafeExternalUrl(rawUrl: string, options?: SafeExternalUrlOptions): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ApiProblemError({
      status: 400,
      code: 'INVALID_EXTERNAL_URL',
      title: 'URL externo inválido',
      detail: 'O endereço fornecido não é um URL válido.',
    });
  }

  if (parsed.username || parsed.password) {
    throw new ApiProblemError({
      status: 400,
      code: 'UNSAFE_EXTERNAL_URL',
      title: 'URL externo não permitido',
      detail: 'URLs com credenciais embutidas não são permitidos.',
    });
  }

  const host = parsed.hostname.toLowerCase();
  const isDevLocalAllowed =
    Boolean(options?.allowLocalHttpInDev) &&
    process.env.NODE_ENV !== 'production' &&
    parsed.protocol === 'http:' &&
    (host === 'localhost' || host === '127.0.0.1');

  if (parsed.protocol !== 'https:' && !isDevLocalAllowed) {
    throw new ApiProblemError({
      status: 400,
      code: 'UNSAFE_EXTERNAL_URL',
      title: 'Protocolo não permitido',
      detail: 'Apenas ligações HTTPS seguras são permitidas para destinos externos.',
    });
  }

  if (!isDevLocalAllowed && isBlockedNetworkHost(host)) {
    throw new ApiProblemError({
      status: 400,
      code: 'SSRF_BLOCKED_HOST',
      title: 'Destino de rede bloqueado',
      detail: 'Pedidos para endereços locais, redes privadas ou metadados cloud não são permitidos.',
    });
  }

  if (options?.allowedHosts?.length || options?.allowedHostSuffixes?.length) {
    const exactMatch = (options.allowedHosts ?? []).some((h) => h.toLowerCase() === host);
    const suffixMatch = (options.allowedHostSuffixes ?? []).some((suffix) => {
      const normalized = suffix.toLowerCase();
      return host === normalized.replace(/^\./, '') || host.endsWith(normalized);
    });
    if (!exactMatch && !suffixMatch && !isDevLocalAllowed) {
      throw new ApiProblemError({
        status: 400,
        code: 'DISALLOWED_EXTERNAL_HOST',
        title: 'Domínio externo não autorizado',
        detail: 'O domínio solicitado não faz parte da lista de destinos externos autorizados.',
      });
    }
  }

  return parsed;
}

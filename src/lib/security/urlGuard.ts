// SSRF / URL safety guard — PRD §6.1, §11.2, §14.3.
// Rejects non-HTTP(S), localhost/loopback, link-local, private ranges, and
// URLs carrying embedded credentials. Redirects must be re-validated with the
// same rules by the caller.

export type UrlGuardResult =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

const PRIVATE_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
]);

function isPrivateIPv4(host: string): boolean {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return true; // malformed → treat as unsafe
  const [a, b] = parts;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // loopback
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 169 && b === 254) return true; // link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIPv6(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "::1" || h === "::") return true; // loopback / unspecified
  if (h.startsWith("fe80")) return true; // link-local
  if (h.startsWith("fc") || h.startsWith("fd")) return true; // unique local
  // IPv4-mapped IPv6 (::ffff:a.b.c.d)
  const mapped = h.match(/::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  return false;
}

export function guardUrl(input: string): UrlGuardResult {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, reason: "URL tidak valid." };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: "Hanya protokol http dan https yang diterima." };
  }
  if (url.username || url.password) {
    return { ok: false, reason: "URL tidak boleh memuat kredensial." };
  }

  const host = url.hostname.toLowerCase();
  if (!host) return { ok: false, reason: "Host tidak valid." };
  if (PRIVATE_HOSTNAMES.has(host)) {
    return { ok: false, reason: "Alamat lokal tidak diizinkan." };
  }
  if (host.endsWith(".local") || host.endsWith(".internal")) {
    return { ok: false, reason: "Domain internal tidak diizinkan." };
  }
  if (isPrivateIPv4(host) || isPrivateIPv6(host)) {
    return { ok: false, reason: "Alamat IP privat/loopback tidak diizinkan." };
  }

  return { ok: true, url };
}

import { Request, Response, NextFunction } from 'express';

// Simple IP whitelist middleware.
// Reads comma-separated entries from process.env.IP_WHITELIST.
// Supports exact IPv4 addresses (e.g. 1.2.3.4) and CIDR ranges (e.g. 192.168.0.0/16).
// Behavior: if IP_WHITELIST is empty or unset, no restriction is applied.

const getWhitelist = (): string[] => {
  const raw = process.env.IP_WHITELIST || '';
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
};

const ipv4ToInt = (ip: string): number => {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return 0;
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
};

const cidrMatches = (ip: string, cidr: string): boolean => {
  if (!cidr.includes('/')) return ip === cidr;
  const [range, bitsStr] = cidr.split('/');
  const bits = Number(bitsStr);
  if (Number.isNaN(bits) || bits < 0 || bits > 32) return false;
  const ipInt = ipv4ToInt(ip);
  const rangeInt = ipv4ToInt(range);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipInt & mask) === (rangeInt & mask);
};

const normalizeClientIp = (req: Request): string => {
  const forwarded = req.headers['x-forwarded-for'];
  let ip = '';
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    // x-forwarded-for can be a comma-separated list; first is the client
    ip = forwarded.split(',')[0].trim();
  } else if (req.ip) {
    ip = req.ip;
  }

  // Express may produce IPv6 mapped IPv4 like ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) ip = ip.replace('::ffff:', '');

  // Strip out port if present (rare on req.ip but safe)
  if (ip.includes(':')) ip = ip.split(':').slice(-1)[0];

  return ip;
};

export const ipWhitelist = (req: Request, res: Response, next: NextFunction) => {
  const list = getWhitelist();
  if (list.length === 0) return next(); // no whitelist configured

  const clientIp = normalizeClientIp(req);

  const allowed = list.some((entry) => {
    if (entry.includes('/')) {
      return cidrMatches(clientIp, entry);
    }
    return clientIp === entry;
  });

  if (allowed) return next();

  // Deny and log
  // eslint-disable-next-line no-console
  console.warn(`[IP WHITELIST] Denied request from IP ${clientIp} to ${req.method} ${req.originalUrl}`);
  return res.status(403).json({ success: false, message: 'Access denied' });
};

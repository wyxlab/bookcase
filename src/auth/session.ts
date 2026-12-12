import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Identity } from './google';

/**
 * The app's own sign-in, given after a Google sign-in so that an editor signs
 * in once a day instead of every hour (Google's tokens last one hour). It is a
 * JWT signed with SESSION_SECRET (HMAC-SHA256) that ends when the page asks,
 * normally at midnight on the device, and never more than a day later.
 */
export interface SessionTokens {
  issue(identity: Identity, endsAt?: Date): { token: string; expiresAt: Date };
  /** The identity in one of our tokens; null if it is ours but not valid; undefined if it is not ours. */
  verify(token: string): Identity | null | undefined;
}

export const MAX_SESSION_MS = 24 * 60 * 60 * 1000;
const MIN_SESSION_MS = 60 * 1000;
const ISSUER = 'bookcase';

const encode = (value: object | Buffer) =>
  (Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value))).toString('base64url');
const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

/** A random secret for when SESSION_SECRET is not set: sessions then end when the server restarts. */
export const randomSecret = () => randomBytes(32).toString('hex');

export function createSessionTokens(secret: string, now: () => number = Date.now): SessionTokens {
  const sign = (data: string) => createHmac('sha256', secret).update(data).digest();

  return {
    issue(identity, endsAt) {
      const start = now();
      const wanted = endsAt?.getTime();
      const end = Number.isFinite(wanted)
        ? Math.min(Math.max(wanted as number, start + MIN_SESSION_MS), start + MAX_SESSION_MS)
        : start + MAX_SESSION_MS;
      const header = encode({ alg: 'HS256', typ: 'JWT' });
      const payload = encode({
        iss: ISSUER,
        email: identity.email,
        name: identity.name,
        iat: Math.floor(start / 1000),
        exp: Math.floor(end / 1000),
      });
      const data = `${header}.${payload}`;
      return { token: `${data}.${encode(sign(data))}`, expiresAt: new Date(Math.floor(end / 1000) * 1000) };
    },

    verify(token) {
      const parts = token.split('.');
      if (parts.length !== 3) return undefined;
      let header: { alg?: string };
      let payload: { iss?: string; email?: unknown; name?: unknown; exp?: unknown };
      try {
        header = decode(parts[0]);
        payload = decode(parts[1]);
      } catch {
        return undefined;
      }
      // Google's tokens are RS256 and issued by Google: not ours, checked elsewhere.
      if (header.alg !== 'HS256' || payload.iss !== ISSUER) return undefined;
      const expected = sign(`${parts[0]}.${parts[1]}`);
      const given = Buffer.from(parts[2], 'base64url');
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
      if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now()) return null;
      if (typeof payload.email !== 'string') return null;
      return { email: payload.email, name: typeof payload.name === 'string' ? payload.name : undefined };
    },
  };
}

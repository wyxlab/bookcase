import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { TokenVerifier } from '../src/auth/google';
import { createSessionTokens, MAX_SESSION_MS } from '../src/auth/session';
import { FakeBookRepository } from './fake-repository';

// Fake Google sign-in: the token is "valid:<email>"; anything else is rejected.
const fakeVerifier: TokenVerifier = async (token) => {
  if (!token.startsWith('valid:')) throw new Error('bad token');
  return { email: token.slice('valid:'.length) };
};
const SECRET = 'x'.repeat(64);
const makeApp = (allowedEmails = ['editor@example.com']) =>
  createApp({ books: new FakeBookRepository(), auth: { verifyToken: fakeVerifier, allowedEmails, sessionSecret: SECRET } });
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const BOOK = { title: 'Il barone rampante' };

describe('session tokens', () => {
  const t0 = Date.UTC(2026, 11, 12, 10, 0, 0);

  it('lasts until the time asked, at most a day', () => {
    const sessions = createSessionTokens(SECRET, () => t0);
    const midnight = new Date(Date.UTC(2026, 11, 12, 23, 0, 0));
    expect(sessions.issue({ email: 'a@b.c' }, midnight).expiresAt).toEqual(midnight);
    expect(sessions.issue({ email: 'a@b.c' }, new Date(t0 + 3 * MAX_SESSION_MS)).expiresAt.getTime()).toBe(t0 + MAX_SESSION_MS);
    expect(sessions.issue({ email: 'a@b.c' }).expiresAt.getTime()).toBe(t0 + MAX_SESSION_MS);
  });

  it('is valid until it expires, and only with the same secret', () => {
    let now = t0;
    const sessions = createSessionTokens(SECRET, () => now);
    const { token } = sessions.issue({ email: 'a@b.c', name: 'A' }, new Date(t0 + 60 * 60 * 1000));
    expect(sessions.verify(token)).toEqual({ email: 'a@b.c', name: 'A' });
    expect(createSessionTokens('y'.repeat(64), () => now).verify(token)).toBeNull();
    now = t0 + 60 * 60 * 1000;
    expect(sessions.verify(token)).toBeNull();
  });

  it('rejects a changed token and ignores tokens that are not its own', () => {
    const sessions = createSessionTokens(SECRET, () => t0);
    const [header, payload, signature] = sessions.issue({ email: 'a@b.c' }).token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), email: 'evil@x.y' })).toString('base64url');
    expect(sessions.verify(`${header}.${forged}.${signature}`)).toBeNull();
    expect(sessions.verify('valid:editor@example.com')).toBeUndefined();
    const googleLike = [{ alg: 'RS256' }, { iss: 'https://accounts.google.com' }].map((p) => Buffer.from(JSON.stringify(p)).toString('base64url'));
    expect(sessions.verify(`${googleLike.join('.')}.sig`)).toBeUndefined();
  });
});

describe('POST /api/session', () => {
  it('trades a Google sign-in for a session that edits until it ends', async () => {
    const app = makeApp();
    const endsAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const res = await request(app).post('/api/session').set(bearer('valid:Editor@Example.com')).send({ endsAt });
    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({ email: 'Editor@Example.com', canEdit: true });
    expect(new Date(res.body.expiresAt).getTime()).toBe(Math.floor(endsAt.getTime() / 1000) * 1000);

    const session = res.body.token;
    expect((await request(app).get('/api/me').set(bearer(session))).body.canEdit).toBe(true);
    expect((await request(app).post('/api/books').set(bearer(session)).send(BOOK)).status).toBe(201);
  });

  it('needs a Google sign-in of an allowed account', async () => {
    const app = makeApp();
    expect((await request(app).post('/api/session').send({})).status).toBe(401);
    expect((await request(app).post('/api/session').set(bearer('nope')).send({})).status).toBe(401);
    const other = await request(app).post('/api/session').set(bearer('valid:someone@example.com')).send({});
    expect(other.status).toBe(403);
    expect(other.body.error.code).toBe('not_allowed');
  });

  it('does not stretch a session with another session', async () => {
    const app = makeApp();
    const { token } = (await request(app).post('/api/session').set(bearer('valid:editor@example.com')).send({})).body;
    const again = await request(app).post('/api/session').set(bearer(token)).send({});
    expect(again.status).toBe(401);
    expect(again.body.error.code).toBe('invalid_token');
  });

  it('stops editing when the account leaves the allowlist', async () => {
    const { token } = (await request(makeApp()).post('/api/session').set(bearer('valid:editor@example.com')).send({})).body;
    // Same secret, the email no longer allowed (as after editing ALLOWED_EMAILS and restarting).
    const res = await request(makeApp(['other@example.com'])).post('/api/books').set(bearer(token)).send(BOOK);
    expect(res.status).toBe(403);
  });

  it('refuses a session signed with another secret', async () => {
    const { token } = (await request(makeApp()).post('/api/session').set(bearer('valid:editor@example.com')).send({})).body;
    const restarted = createApp({
      books: new FakeBookRepository(),
      auth: { verifyToken: fakeVerifier, allowedEmails: ['editor@example.com'] }, // a random secret
    });
    const res = await request(restarted).post('/api/books').set(bearer(token)).send(BOOK);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('invalid_token');
  });
});

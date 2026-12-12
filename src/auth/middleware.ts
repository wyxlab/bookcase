import type { Request, RequestHandler } from 'express';
import { z } from 'zod';
import { HttpError } from '../http/errors';
import type { Identity, TokenVerifier } from './google';
import { createSessionTokens, randomSecret, type SessionTokens } from './session';

export interface AuthOptions {
  /** Undefined when sign-in is not configured: then nobody can change the catalogue. */
  verifyToken?: TokenVerifier;
  /** Emails of the accounts allowed to add, edit and delete books. */
  allowedEmails: string[];
  /** Signs the app's daily sessions; a random one (sessions end on restart) when not given. */
  sessionSecret?: string;
}

export interface User extends Identity {
  canEdit: boolean;
}

const notConfigured = () =>
  new HttpError(503, 'auth_not_configured', 'Sign-in is not configured on this server (GOOGLE_CLIENT_ID)');
const invalidToken = () => new HttpError(401, 'invalid_token', 'The sign-in has expired or is not valid; sign in again');

/** Body of POST /api/session: when the session should end (the page sends its next midnight). */
const SessionRequestSchema = z.strictObject({ endsAt: z.coerce.date().optional() });

export function createAuth({ verifyToken, allowedEmails, sessionSecret }: AuthOptions) {
  const allowed = new Set(allowedEmails.map((e) => e.toLowerCase()));
  const sessions: SessionTokens = createSessionTokens(sessionSecret || randomSecret());
  const asUser = (identity: Identity): User => ({ ...identity, canEdit: allowed.has(identity.email.toLowerCase()) });

  function bearer(req: Request): string | null {
    const header = req.headers.authorization;
    if (!header) return null;
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match) throw new HttpError(401, 'invalid_token', 'Malformed Authorization header');
    return match[1];
  }

  /** Checks a Google ID token only (a new sign-in). */
  async function googleIdentity(token: string): Promise<Identity> {
    if (!verifyToken) throw notConfigured();
    try {
      return await verifyToken(token);
    } catch {
      throw invalidToken();
    }
  }

  /**
   * The user behind "Authorization: Bearer <token>", or null without the header.
   * The token is one of our daily sessions or a Google ID token. The allowlist
   * is checked on every request, so removing an email takes effect at once.
   */
  async function userFrom(req: Request): Promise<User | null> {
    const token = bearer(req);
    if (!token) return null;
    if (!verifyToken) throw notConfigured();
    const session = sessions.verify(token);
    if (session === null) throw invalidToken();
    return asUser(session ?? (await googleIdentity(token)));
  }

  /** Lets the request through only for a signed-in account on the allowlist. */
  const requireEditor: RequestHandler = async (req, _res, next) => {
    if (!verifyToken) throw notConfigured();
    const user = await userFrom(req);
    if (!user) throw new HttpError(401, 'sign_in_required', 'Sign in with Google to change the bookcase');
    if (!user.canEdit) {
      throw new HttpError(403, 'not_allowed', `${user.email} is not allowed to change the bookcase`);
    }
    next();
  };

  /** GET /api/me: who is signed in and whether they may edit. */
  const me: RequestHandler = async (req, res) => {
    const user = await userFrom(req);
    if (!user) throw new HttpError(401, 'sign_in_required', 'Not signed in');
    res.json(user);
  };

  /**
   * POST /api/session: trades a fresh Google sign-in of an allowed account for a
   * session that lasts until endsAt (at most a day). Only a Google token is
   * accepted, so a session can't be stretched: a new day needs a new sign-in.
   */
  const startSession: RequestHandler = async (req, res) => {
    const token = bearer(req);
    if (!token) throw new HttpError(401, 'sign_in_required', 'Sign in with Google first');
    if (sessions.verify(token) !== undefined) {
      throw new HttpError(401, 'invalid_token', 'A new session needs a Google sign-in');
    }
    const user = asUser(await googleIdentity(token));
    if (!user.canEdit) throw new HttpError(403, 'not_allowed', `${user.email} is not allowed to change the bookcase`);
    const parsed = SessionRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new HttpError(400, 'validation_error', 'endsAt must be a date');
    const { token: sessionToken, expiresAt } = sessions.issue(user, parsed.data.endsAt);
    res.status(201).json({ token: sessionToken, expiresAt, user });
  };

  return { requireEditor, me, startSession };
}

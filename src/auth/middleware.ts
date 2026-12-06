import type { Request, RequestHandler } from 'express';
import { HttpError } from '../http/errors';
import type { Identity, TokenVerifier } from './google';

export interface AuthOptions {
  /** Undefined when sign-in is not configured: then nobody can change the catalogue. */
  verifyToken?: TokenVerifier;
  /** Emails of the accounts allowed to add, edit and delete books. */
  allowedEmails: string[];
}

export interface User extends Identity {
  canEdit: boolean;
}

const notConfigured = () =>
  new HttpError(503, 'auth_not_configured', 'Sign-in is not configured on this server (GOOGLE_CLIENT_ID)');

export function createAuth({ verifyToken, allowedEmails }: AuthOptions) {
  const allowed = new Set(allowedEmails.map((e) => e.toLowerCase()));

  /** The user behind "Authorization: Bearer <Google ID token>", or null without the header. */
  async function userFrom(req: Request): Promise<User | null> {
    const header = req.headers.authorization;
    if (!header) return null;
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match) throw new HttpError(401, 'invalid_token', 'Malformed Authorization header');
    if (!verifyToken) throw notConfigured();
    let identity: Identity;
    try {
      identity = await verifyToken(match[1]);
    } catch {
      throw new HttpError(401, 'invalid_token', 'The sign-in has expired or is not valid; sign in again');
    }
    return { ...identity, canEdit: allowed.has(identity.email.toLowerCase()) };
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

  return { requireEditor, me };
}

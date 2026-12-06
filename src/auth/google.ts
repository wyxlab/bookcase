import { OAuth2Client } from 'google-auth-library';

export interface Identity {
  email: string;
  name?: string;
  picture?: string;
}

/** Checks a sign-in token and returns who it belongs to; throws if it is not valid. */
export type TokenVerifier = (idToken: string) => Promise<Identity>;

/**
 * Verifies Google ID tokens (from Google Identity Services on the web, or a
 * native Google sign-in on Android): signature, expiry, issuer, and that the
 * token was issued for one of our OAuth client IDs.
 */
export function googleTokenVerifier(clientIds: string[]): TokenVerifier {
  const client = new OAuth2Client();
  return async (idToken) => {
    const ticket = await client.verifyIdToken({ idToken, audience: clientIds });
    const payload = ticket.getPayload();
    if (!payload?.email || payload.email_verified !== true) {
      throw new Error('The Google account has no verified email address');
    }
    return { email: payload.email.toLowerCase(), name: payload.name, picture: payload.picture };
  };
}

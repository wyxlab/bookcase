export type CoverContentType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface CoverImage {
  contentType: CoverContentType;
  data: Buffer;
}

export interface StoredCover extends CoverImage {
  updatedAt: Date;
}

export const MAX_COVER_BYTES = 2 * 1024 * 1024;

/** Recognises the image type from its first bytes, ignoring what the sender claims. */
export function detectImageType(data: Buffer): CoverContentType | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (data.length >= 12 && data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

/**
 * Hosts the server may download covers from: the image servers of the ISBN
 * lookup services. Anything else is refused, so the endpoint cannot be used to
 * make this server fetch arbitrary addresses.
 */
const COVER_HOSTS = ['covers.openlibrary.org', 'archive.org', 'books.google.com', 'books.googleusercontent.com'];

export function isAllowedCoverUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return false;
  const host = url.hostname.toLowerCase();
  return COVER_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

export class CoverDownloadError extends Error {}

/**
 * Downloads a cover from an allowed host. Redirects are followed by hand so
 * each hop is checked against the allowlist too.
 */
export async function downloadCover(startUrl: string, fetchFn: typeof fetch = fetch): Promise<CoverImage> {
  let url = startUrl;
  for (let hop = 0; hop < 5; hop++) {
    if (!isAllowedCoverUrl(url)) throw new CoverDownloadError('This address is not an allowed cover source');
    const res = await fetchFn(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new CoverDownloadError('Cover redirect without a location');
      url = new URL(location, url).toString();
      continue;
    }
    if (!res.ok) throw new CoverDownloadError(`The cover could not be downloaded (HTTP ${res.status})`);
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > MAX_COVER_BYTES) throw new CoverDownloadError('The cover is too large');
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > MAX_COVER_BYTES) throw new CoverDownloadError('The cover is too large');
    const contentType = detectImageType(data);
    if (!contentType) throw new CoverDownloadError('The download is not a JPEG, PNG or WebP image');
    return { contentType, data };
  }
  throw new CoverDownloadError('Too many redirects');
}

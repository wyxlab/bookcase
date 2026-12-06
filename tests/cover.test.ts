import { describe, expect, it } from 'vitest';
import { CoverDownloadError, detectImageType, downloadCover, isAllowedCoverUrl } from '../src/books/cover';

export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);

describe('detectImageType', () => {
  it('recognises JPEG, PNG and WebP by their bytes', () => {
    expect(detectImageType(JPEG)).toBe('image/jpeg');
    expect(detectImageType(PNG)).toBe('image/png');
    expect(detectImageType(WEBP)).toBe('image/webp');
  });

  it('rejects anything else', () => {
    expect(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(detectImageType(Buffer.from('GIF89a'))).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });
});

describe('isAllowedCoverUrl', () => {
  it('allows https on the lookup services image hosts', () => {
    expect(isAllowedCoverUrl('https://covers.openlibrary.org/b/id/123-L.jpg')).toBe(true);
    expect(isAllowedCoverUrl('https://ia800505.us.archive.org/view_archive.php?x=1')).toBe(true);
    expect(isAllowedCoverUrl('https://books.google.com/books/content?id=abc&printsec=frontcover&img=1')).toBe(true);
  });

  it('refuses other hosts, plain http, look-alikes and odd ports', () => {
    expect(isAllowedCoverUrl('http://covers.openlibrary.org/b/id/1-L.jpg')).toBe(false);
    expect(isAllowedCoverUrl('https://evil.example/cover.jpg')).toBe(false);
    expect(isAllowedCoverUrl('https://notarchive.org/x.jpg')).toBe(false);
    expect(isAllowedCoverUrl('https://archive.org.evil.example/x.jpg')).toBe(false);
    expect(isAllowedCoverUrl('https://covers.openlibrary.org:8443/x.jpg')).toBe(false);
    expect(isAllowedCoverUrl('https://user:pw@covers.openlibrary.org/x.jpg')).toBe(false);
    expect(isAllowedCoverUrl('https://127.0.0.1/x.jpg')).toBe(false);
    expect(isAllowedCoverUrl('not a url')).toBe(false);
  });
});

/** A fetch stand-in answering from a table of URL -> response. */
function fakeFetch(responses: Record<string, Response>): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    const res = responses[url];
    if (!res) throw new Error(`unexpected fetch ${url}`);
    return res;
  }) as typeof fetch;
}

describe('downloadCover', () => {
  const start = 'https://covers.openlibrary.org/b/id/1-L.jpg';

  it('follows redirects within the allowed hosts and checks the bytes', async () => {
    const fetchFn = fakeFetch({
      [start]: new Response(null, { status: 302, headers: { location: 'https://ia800505.us.archive.org/1.jpg' } }),
      'https://ia800505.us.archive.org/1.jpg': new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } }),
    });
    await expect(downloadCover(start, fetchFn)).resolves.toEqual({ contentType: 'image/jpeg', data: JPEG });
  });

  it('refuses a redirect to another host', async () => {
    const fetchFn = fakeFetch({
      [start]: new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data' } }),
    });
    await expect(downloadCover(start, fetchFn)).rejects.toBeInstanceOf(CoverDownloadError);
  });

  it('refuses downloads that are not images', async () => {
    const fetchFn = fakeFetch({ [start]: new Response('<html>nope</html>', { headers: { 'content-type': 'image/jpeg' } }) });
    await expect(downloadCover(start, fetchFn)).rejects.toThrow(/not a JPEG, PNG or WebP/);
  });
});

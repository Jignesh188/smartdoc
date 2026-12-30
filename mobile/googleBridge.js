export const origin = 'https://smartdoc-m52p.vercel.app';

export function googleNonce(url, data) {
  // Android WebMessageListener sends the bare origin. Older WebViews send a page URL.
  if (typeof url !== 'string' || (url !== origin && !url.startsWith(origin + '/'))) return null;
  if (typeof data !== 'string') return null;
  return /^smartdoc-google:([A-Za-z0-9_-]{43})$/.exec(data)?.[1] ?? null;
}

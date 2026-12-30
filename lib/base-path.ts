/**
 * The path the app runs under, such as "/claypixels" for museum.example/claypixels,
 * or "" when it has a web address of its own. Fixed when the app is built
 * (BASE_PATH in .env for Docker).
 *
 * Next.js adds it to <Link>, router and redirect() in pages by itself. Every other
 * address (fetch, <img>, <a>, scripts, redirect() in a route.ts) has to start with it. Safe to import from browser code.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Add the base path to an address on this site, unless it has it already. Other addresses stay as they are. */
export function withBasePath(url: string): string {
  if (!url.startsWith('/') || url.startsWith('//') || url.startsWith(`${BASE_PATH}/`)) return url;
  return BASE_PATH + url;
}

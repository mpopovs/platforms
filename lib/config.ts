import path from 'node:path';
import { BASE_PATH } from './base-path';

/** Server-only settings, read from the environment at run time (never baked into the build). */

/** The public address of this installation with its base path, without a trailing slash. Used in QR codes and worksheets. */
export function getBaseUrl(): string {
  return new URL(process.env.PUBLIC_URL || 'http://localhost:3000').origin + BASE_PATH;
}

/** Cookies are marked Secure only when the site is served over https. */
export function secureCookies(): boolean {
  return getBaseUrl().startsWith('https://');
}

export function getMuseumName(): string {
  return process.env.MUSEUM_NAME || 'Claypixels';
}

/** Folder holding the database file and all uploaded files. Must be on a permanent local disk. */
export function getDataDir(): string {
  return path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || './data');
}

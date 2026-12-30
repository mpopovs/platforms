/** Addresses of stored files. Safe to import from browser code. */
import { BASE_PATH } from './base-path';

/** All uploaded files are served by the app itself under this path. */
export const FILES_PATH = `${BASE_PATH}/files/`;

/**
 * Address of a smaller WebP copy of a stored image, made by the app on request.
 * Anything that isn't a stored file (data: or blob: previews) is returned unchanged.
 */
export function getStorageThumbnailUrl(
  url: string,
  options: { width?: number; height?: number; quality?: number } = {}
): string {
  if (!url || !url.startsWith(FILES_PATH)) return url;

  const { width = 300, height, quality = 60 } = options;
  const params = new URLSearchParams({ width: String(width), quality: String(quality) });
  // With a height the image is cropped to exactly that box; without one it keeps its proportions.
  if (height) params.set('height', String(height));
  return `${url.split('?')[0]}?${params}`;
}

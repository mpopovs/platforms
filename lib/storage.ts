import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getDataDir } from './config';
import { FILES_PATH } from './file-urls';

/**
 * Uploaded files, kept in ordinary folders under DATA_DIR/files.
 *
 * Every saved file gets a new random name and is never overwritten, so browsers
 * and the TV can cache addresses forever and a replaced model shows up at once.
 */

export const BUCKETS = {
  MODELS_3D: '3d-models',
  TEXTURE_TEMPLATES: 'texture-templates',
  PROCESSED_TEXTURES: 'processed-textures',
  VIEWER_LOGOS: 'viewer-logos',
  /** Visitors' original photos. Served to signed-in staff only. */
  ORIGINAL_PHOTOS: 'original-photos',
} as const;

export type Bucket = (typeof BUCKETS)[keyof typeof BUCKETS];
const BUCKET_NAMES = new Set<string>(Object.values(BUCKETS));

export function getFilesDir(): string {
  return path.join(getDataDir(), 'files');
}

/** Deleted files wait here until the nightly backup job removes them for good. */
export function getTrashDir(): string {
  return path.join(getDataDir(), 'trash');
}

/**
 * Turn a stored address into its location on disk, or null if it isn't one.
 * Rejects anything that could point outside the files folder.
 */
export function resolveFileUrl(url: string | null | undefined): { bucket: Bucket; file: string } | null {
  if (!url?.startsWith(FILES_PATH)) return null;
  const segments = url.slice(FILES_PATH.length).split('?')[0].split('/');
  if (segments.length < 2 || !BUCKET_NAMES.has(segments[0])) return null;
  if (segments.some((s) => !/^[\w-][\w.-]*$/.test(s))) return null;
  return { bucket: segments[0] as Bucket, file: path.join(getFilesDir(), ...segments) };
}

/** Save a file under `<bucket>/<folders>/<random>.<extension>` and return its address. */
export async function saveFile(
  bucket: Bucket,
  folders: string[],
  extension: string,
  data: Buffer
): Promise<string> {
  const url = `${FILES_PATH}${[bucket, ...folders, `${crypto.randomBytes(12).toString('hex')}.${extension}`].join('/')}`;
  const target = resolveFileUrl(url);
  if (!target) throw new Error('Invalid file location');
  await fs.mkdir(path.dirname(target.file), { recursive: true });
  // Write under a temporary name first, so a crash never leaves a half-written file in use.
  const temporary = `${target.file}.part`;
  await fs.writeFile(temporary, data);
  await fs.rename(temporary, target.file);
  return url;
}

/** Move files to the trash. Missing files are ignored: the database record is what matters. */
export async function trashFiles(urls: Array<string | null | undefined>): Promise<void> {
  await fs.mkdir(getTrashDir(), { recursive: true });
  for (const url of urls) {
    const target = resolveFileUrl(url);
    if (!target) continue;
    const trashed = path.join(getTrashDir(), `${target.bucket}_${path.basename(target.file)}`);
    try {
      await fs.rename(target.file, trashed);
      // The trash is emptied by age, counted from now rather than from the upload.
      const now = new Date();
      await fs.utimes(trashed, now, now);
    } catch (error: any) {
      if (error.code !== 'ENOENT') console.error('Could not move file to trash:', url, error);
    }
  }
}

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/svg+xml': 'svg',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/** Save an image uploaded by staff as it is, or explain why it was refused. */
export async function saveImage(
  bucket: Bucket,
  folders: string[],
  file: unknown
): Promise<{ url: string } | { error: string }> {
  if (!(file instanceof File)) return { error: 'Image file is required' };
  const extension = IMAGE_EXTENSIONS[file.type];
  if (!extension) return { error: 'Supported image formats: SVG, PNG, JPG, WebP, GIF' };
  if (file.size > MAX_IMAGE_BYTES) return { error: 'File too large. Maximum size: 20MB' };
  return { url: await saveFile(bucket, folders, extension, await fileToBuffer(file)) };
}

const MODEL_EXTENSIONS = ['glb', 'gltf', 'obj', 'fbx'];

/** The model file's extension if it is a supported 3D format, otherwise null. */
export function getModelExtension(fileName: string): string | null {
  const extension = fileName.toLowerCase().split('.').pop() ?? '';
  return MODEL_EXTENSIONS.includes(extension) ? extension : null;
}

export async function fileToBuffer(file: File): Promise<Buffer> {
  return Buffer.from(await file.arrayBuffer());
}

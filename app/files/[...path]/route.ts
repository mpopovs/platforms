import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { getStaff } from '@/lib/auth';
import { getDataDir } from '@/lib/config';
import { FILES_PATH } from '@/lib/file-urls';
import { BUCKETS, resolveFileUrl } from '@/lib/storage';

const CONTENT_TYPES: Record<string, string> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  obj: 'text/plain',
  fbx: 'application/octet-stream',
};
const RESIZABLE = new Set(['webp', 'png', 'jpg', 'jpeg']);

function clampInt(value: string | null, min: number, max: number): number | null {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}

/** Make (once) and return the path of a smaller WebP copy. Copies can be deleted at any time. */
async function getResizedCopy(file: string, width: number, height: number | null, quality: number): Promise<string> {
  const name = `${path.basename(file, path.extname(file))}_${width}x${height ?? 'auto'}_q${quality}.webp`;
  const dir = path.join(getDataDir(), 'thumbnails');
  const target = path.join(dir, name);
  try {
    await fs.access(target);
    return target;
  } catch {
    // Not made yet.
  }
  await fs.mkdir(dir, { recursive: true });
  const temporary = `${target}.${process.pid}.${Math.random().toString(36).slice(2)}.part`;
  await sharp(file)
    .rotate()
    .resize({ width, height: height ?? undefined, fit: height ? 'cover' : 'inside', withoutEnlargement: !height })
    .webp({ quality })
    .toFile(temporary);
  await fs.rename(temporary, target);
  return target;
}

/** Serves uploaded files, with optional ?width= &height= &quality= for smaller copies of images. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const stored = resolveFileUrl(FILES_PATH + (await params).path.join('/'));
  if (!stored) return new NextResponse('Not found', { status: 404 });

  const isPrivate = stored.bucket === BUCKETS.ORIGINAL_PHOTOS;
  if (isPrivate && !(await getStaff())) return new NextResponse('Not found', { status: 404 });

  let file = stored.file;
  let extension = path.extname(file).slice(1).toLowerCase();
  try {
    await fs.access(file);
    // Rounded up to steps of 50, so nobody can fill the disk by asking for every possible size.
    const width = clampInt(request.nextUrl.searchParams.get('width'), 50, 2048);
    if (width && RESIZABLE.has(extension)) {
      const step = (n: number) => Math.min(2048, Math.ceil(n / 50) * 50);
      const height = clampInt(request.nextUrl.searchParams.get('height'), 50, 2048);
      const quality = clampInt(request.nextUrl.searchParams.get('quality'), 10, 100) ?? 60;
      file = await getResizedCopy(file, step(width), height && step(height), Math.ceil(quality / 10) * 10);
      extension = 'webp';
    }

    const { size } = await fs.stat(/* turbopackIgnore: true */ file);
    return new NextResponse(Readable.toWeb(createReadStream(/* turbopackIgnore: true */ file)) as ReadableStream, {
      headers: {
        'Content-Type': CONTENT_TYPES[extension] ?? 'application/octet-stream',
        'Content-Length': String(size),
        'Cache-Control': isPrivate ? 'private, no-store' : 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        // An uploaded SVG opened directly must not be able to run scripts on this site.
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
      },
    });
  } catch (error: any) {
    if (error.code === 'ENOENT') return new NextResponse('Not found', { status: 404 });
    console.error('Could not serve file:', stored.file, error);
    return new NextResponse('Error', { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';

import sharp from 'sharp';
import { BUCKETS, fileToBuffer, saveFile, trashFiles } from '@/lib/storage';
import { generateTextureId } from '@/lib/types/viewer';
import { createModelTexture, getViewerConfig, getViewerModel } from '@/lib/viewers';

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const TEXTURE_SIZE = 2048;

function checkPhoto(file: unknown): string | null {
  if (!(file instanceof File)) return 'Photo file is required';
  if (file.size > MAX_PHOTO_BYTES) return 'File size must be less than 10MB';
  return null;
}

/**
 * POST /api/upload-texture
 * Public: a visitor's drawing, already cropped to the worksheet in their browser.
 * Every image is re-encoded here, so only real image data is ever stored.
 */
export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const photo = form.get('photo') as File;
    const original = (form.get('originalPhoto') as File | null) ?? photo;
    const problem = checkPhoto(photo) ?? checkPhoto(original);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });

    const viewer = await getViewerConfig(String(form.get('viewerId')));
    const model = await getViewerModel(String(form.get('modelId')));
    if (!viewer || !model) return NextResponse.json({ error: 'Model not found' }, { status: 404 });
    // Classes use the models of their museum viewer.
    if (model.viewer_id !== (viewer.parentViewerId ?? viewer.id)) {
      return NextResponse.json({ error: 'Invalid model for this viewer' }, { status: 400 });
    }

    let texture: Buffer;
    let originalJpeg: Buffer;
    try {
      texture = await sharp(await fileToBuffer(photo))
        .rotate()
        .resize(TEXTURE_SIZE, TEXTURE_SIZE, { fit: 'cover' })
        .webp({ quality: 90 })
        .toBuffer();
      // Saved without location or camera details: sharp drops metadata by default.
      originalJpeg = await sharp(await fileToBuffer(original))
        .rotate()
        .resize(TEXTURE_SIZE, TEXTURE_SIZE, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toBuffer();
    } catch {
      return NextResponse.json({ error: 'File must be an image' }, { status: 400 });
    }

    const textureId = generateTextureId();
    const folders = [viewer.id, model.id];
    const correctedTextureUrl = await saveFile(BUCKETS.PROCESSED_TEXTURES, folders, 'webp', texture);
    const originalPhotoUrl = await saveFile(BUCKETS.ORIGINAL_PHOTOS, folders, 'jpg', originalJpeg);
    try {
      const { queueNumber } = await createModelTexture({
        id: textureId,
        modelId: model.id,
        originalPhotoUrl,
        correctedTextureUrl,
        sourceViewerId: viewer.id,
      });
      return NextResponse.json({
        success: true,
        textureId,
        viewerId: viewer.id,
        modelId: model.id,
        correctedTextureUrl,
        queueNumber,
      });
    } catch (error) {
      await trashFiles([correctedTextureUrl, originalPhotoUrl]);
      throw error;
    }
  } catch (error) {
    console.error('Error uploading texture:', error);
    return NextResponse.json({ error: 'Failed to upload texture' }, { status: 500 });
  }
}

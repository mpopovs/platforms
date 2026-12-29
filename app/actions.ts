'use server';

import bcrypt from 'bcryptjs';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import {
  changePassword,
  checkPassword,
  endStaffSession,
  getStaff,
  MIN_PASSWORD_LENGTH,
  startStaffSession,
} from '@/lib/auth';
import { clearFailures, getClientIp, isLocked, recordFailure } from '@/lib/login-attempts';
import {
  changePin,
  createViewer,
  createViewerModel,
  deleteViewer,
  deleteViewerModel,
  generatePin,
  getFreeMarkerIdBase,
  getPlainPin,
  getViewerConfig,
  getViewerModel,
  getViewerModelsWithTextures,
  newShortCode,
  rememberPlainPin,
  updateViewer,
  updateViewerModel,
} from '@/lib/viewers';
import { BUCKETS, fileToBuffer, getModelExtension, saveFile } from '@/lib/storage';
import { generateModelId, generateViewerId } from '@/lib/types/viewer';
import {
  createExhibitionConfig,
  deleteExhibitionConfig,
  getExhibitionConfigById,
  regenerateExhibitionAccessToken,
  updateExhibitionConfig,
} from '@/lib/exhibition';
import type {
  ExhibitionCellConfig,
  ExhibitionTunables,
  GridLayout,
  TextureChangeBlinkConfig,
  WaterfallConfig,
} from '@/lib/types/exhibition';

type ActionResult = { success: boolean; error?: string; message?: string };

const NOT_SIGNED_IN = { success: false, error: 'You must be logged in' };
const MAX_MODEL_BYTES = 50 * 1024 * 1024;

// ─── Staff login ────────────────────────────────────────────────────────────

export async function loginAction(_prevState: unknown, formData: FormData): Promise<{ success: boolean; error?: string }> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const key = `staff:${getClientIp(await headers())}`;

  if (isLocked(key)) return { success: false, error: 'Too many failed attempts. Please try again in 15 minutes.' };
  const staff = await checkPassword(email, password);
  if (!staff) {
    recordFailure(key);
    return { success: false, error: 'Wrong email or password' };
  }
  clearFailures(key);
  await startStaffSession(staff.id);
  return { success: true };
}

export async function logoutAction(): Promise<void> {
  await endStaffSession();
}

export async function changePasswordAction(
  _prevState: unknown,
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  const staff = await getStaff();
  if (!staff) return NOT_SIGNED_IN;
  const newPassword = String(formData.get('newPassword') ?? '');
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return { success: false, error: `The new password needs at least ${MIN_PASSWORD_LENGTH} characters` };
  }
  if (newPassword !== formData.get('confirmPassword')) return { success: false, error: 'Passwords do not match' };
  if (!(await checkPassword(staff.email, String(formData.get('currentPassword') ?? '')))) {
    return { success: false, error: 'Current password is incorrect' };
  }
  await changePassword(staff.id, newPassword);
  return { success: true };
}

// ─── Viewers ────────────────────────────────────────────────────────────────

export async function createViewerAction(_prevState: any, formData: FormData) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  const name = (formData.get('name') as string)?.trim();
  if (!name) return { success: false, error: 'Viewer name is required' };

  const viewerId = generateViewerId();
  const pin = generatePin();
  await createViewer({
    id: viewerId,
    name,
    pinHash: await bcrypt.hash(pin, 10),
    shortCode: await newShortCode(),
    settings: {
      displayTitle: (formData.get('displayTitle') as string) || name,
      displayMessage: (formData.get('displayMessage') as string) || '',
      backgroundColor: '#ffffff',
      textColor: '#000000',
    },
  });
  await rememberPlainPin(viewerId, pin);

  revalidatePath('/admin/viewers');
  return { success: true, viewerId, pin, message: 'Viewer created successfully' };
}

export async function updateViewerAction(_prevState: any, formData: FormData) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  const viewerId = formData.get('viewerId') as string;
  const existing = await getViewerConfig(viewerId);
  if (!existing) return { success: false, error: 'Viewer not found' };

  const settings = { ...existing.settings };
  for (const key of ['displayTitle', 'displayMessage', 'backgroundColor', 'textColor'] as const) {
    const value = formData.get(key) as string;
    if (value) settings[key] = value;
  }
  await updateViewer(viewerId, { name: (formData.get('name') as string) || existing.name, settings });

  revalidatePath('/admin/viewers');
  return { success: true, message: 'Viewer updated successfully' };
}

export async function deleteViewerAction(_prevState: any, formData: FormData) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  await deleteViewer(formData.get('viewerId') as string);
  revalidatePath('/admin/viewers');
  return { success: true, message: 'Viewer deleted successfully' };
}

export async function generateNewPinAction(_prevState: any, formData: FormData) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  const viewerId = formData.get('viewerId') as string;
  if (!(await getViewerConfig(viewerId))) return { success: false, error: 'Viewer not found' };

  const pin = generatePin();
  await changePin(viewerId, pin, await bcrypt.hash(pin, 10));
  revalidatePath('/admin/viewers');
  return {
    success: true,
    pin,
    message: 'New PIN generated successfully. All existing viewer sessions have been invalidated.',
  };
}

export async function getCurrentPinAction(
  viewerId: string
): Promise<{ success: boolean; error?: string; pin?: string; needsGeneration?: boolean }> {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  const pin = await getPlainPin(viewerId);
  if (!pin) {
    return { success: false, error: 'PIN not available. Generate a new PIN to view it.', needsGeneration: true };
  }
  return { success: true, pin };
}

// ─── 3D models ──────────────────────────────────────────────────────────────

/** Store a model file, or explain why it was refused. */
async function saveModelFile(viewerId: string, modelId: string, file: File): Promise<{ url: string } | { error: string }> {
  const extension = getModelExtension(file.name);
  if (!extension) return { error: 'Invalid 3D model file. Supported formats: .glb, .gltf, .obj, .fbx' };
  if (file.size > MAX_MODEL_BYTES) return { error: 'File too large. Maximum size: 50MB' };
  return { url: await saveFile(BUCKETS.MODELS_3D, [viewerId, modelId], extension, await fileToBuffer(file)) };
}

export async function upload3DModelAction(_prevState: any, formData: FormData) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  const viewerId = formData.get('viewerId') as string;
  const name = formData.get('modelName') as string;
  const file = formData.get('modelFile') as File;
  if (!viewerId || !name || !file) return { success: false, error: 'All fields are required' };

  const viewer = await getViewerConfig(viewerId);
  if (!viewer) return { success: false, error: 'Viewer not found' };
  if (viewer.parentViewerId) return { success: false, error: 'Classes use the models of their museum viewer' };

  try {
    const markerIdBase = await getFreeMarkerIdBase(viewerId);
    if (markerIdBase === null) return { success: false, error: 'A viewer can hold at most 25 models' };
    const modelId = generateModelId();
    const saved = await saveModelFile(viewerId, modelId, file);
    if ('error' in saved) return { success: false, error: saved.error };
    await createViewerModel({ id: modelId, viewerId, name, fileUrl: saved.url, shortCode: await newShortCode(), markerIdBase });
    revalidatePath('/admin/viewers');
    return { success: true, modelId, message: 'Model uploaded successfully' };
  } catch (error: any) {
    console.error('Error uploading 3D model:', error);
    return { success: false, error: error.message || 'Failed to upload model' };
  }
}

export async function delete3DModelAction(_prevState: any, formData: FormData): Promise<ActionResult> {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  const modelId = formData.get('modelId') as string;
  if (!(await getViewerModel(modelId))) return { success: false, error: 'Model not found' };
  await deleteViewerModel(modelId);
  revalidatePath('/admin/viewers');
  return { success: true, message: 'Model deleted successfully' };
}

export async function updateModelNameAction(_prevState: any, formData: FormData) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  const modelId = formData.get('modelId') as string;
  const name = formData.get('modelName') as string;
  if (!name) return { success: false, error: 'Model name is required' };
  if (!(await getViewerModel(modelId))) return { success: false, error: 'Model not found' };
  await updateViewerModel(modelId, { name });
  revalidatePath('/admin/viewers');
  return { success: true, message: 'Model name updated successfully' };
}

export async function updateModelFileAction(_prevState: any, formData: FormData) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  const file = formData.get('modelFile') as File;
  const model = await getViewerModel(formData.get('modelId') as string);
  if (!model) return { success: false, error: 'Model not found' };
  if (!file) return { success: false, error: 'Model file is required' };

  try {
    const saved = await saveModelFile(model.viewer_id, model.id, file);
    if ('error' in saved) return { success: false, error: saved.error };
    await updateViewerModel(model.id, { model_file_url: saved.url });
    revalidatePath('/admin/viewers');
    return { success: true, message: '3D model file updated successfully' };
  } catch (error: any) {
    console.error('Error updating model file:', error);
    return { success: false, error: error.message || 'Failed to update model file' };
  }
}

export async function getViewerModelsWithTexturesAction(viewerId: string) {
  if (!(await getStaff())) return [];
  const config = await getViewerConfig(viewerId);
  return config ? getViewerModelsWithTextures(config) : [];
}

// ─── Exhibition Grid ────────────────────────────────────────────────────────

/** Create a new named exhibition config. */
export async function createExhibitionConfigAction(input: {
  name: string;
  layout: GridLayout;
  cells: ExhibitionCellConfig[];
  tunables?: Partial<ExhibitionTunables>;
  modelScale?: number;
  waterfall?: Partial<WaterfallConfig>;
  showConnectionIndicator?: boolean;
  backgroundColor?: string;
  textureChangeBlink?: Partial<TextureChangeBlinkConfig>;
  randomTextureTiming?: boolean;
}) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  if (!input.name?.trim()) return { success: false, error: 'Name is required' };

  try {
    const { config, accessToken } = await createExhibitionConfig(
      input.name.trim(),
      input.layout,
      input.cells,
      input.tunables,
      {
        modelScale: input.modelScale,
        waterfall: input.waterfall,
        showConnectionIndicator: input.showConnectionIndicator,
        backgroundColor: input.backgroundColor,
        textureChangeBlink: input.textureChangeBlink,
        randomTextureTiming: input.randomTextureTiming,
      }
    );
    return { success: true, config: { ...config, accessToken } };
  } catch (error: any) {
    console.error('Error creating exhibition config:', error);
    return { success: false, error: error.message || 'Failed to create exhibition config' };
  }
}

/** Update an existing exhibition config's name/layout/cells/tunables/display settings. */
export async function updateExhibitionConfigAction(
  id: string,
  updates: {
    name?: string;
    layout?: GridLayout;
    cells?: ExhibitionCellConfig[];
    tunables?: Partial<ExhibitionTunables>;
    modelScale?: number;
    waterfall?: Partial<WaterfallConfig>;
    showConnectionIndicator?: boolean;
    backgroundColor?: string;
    textureChangeBlink?: Partial<TextureChangeBlinkConfig>;
    randomTextureTiming?: boolean;
  }
) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  try {
    const existing = await getExhibitionConfigById(id);
    if (!existing) return { success: false, error: 'Exhibition config not found' };

    const config = await updateExhibitionConfig(id, updates);
    revalidatePath('/admin/exhibition');
    return { success: true, config };
  } catch (error: any) {
    console.error('Error updating exhibition config:', error);
    return { success: false, error: error.message || 'Failed to update exhibition config' };
  }
}

/** Delete an exhibition config. */
export async function deleteExhibitionConfigAction(id: string) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  try {
    const existing = await getExhibitionConfigById(id);
    if (!existing) return { success: false, error: 'Exhibition config not found' };

    await deleteExhibitionConfig(id);
    revalidatePath('/admin/exhibition');
    return { success: true };
  } catch (error: any) {
    console.error('Error deleting exhibition config:', error);
    return { success: false, error: error.message || 'Failed to delete exhibition config' };
  }
}

/** Issue a new access token for the show route, invalidating the old show URL. */
export async function regenerateExhibitionTokenAction(id: string) {
  if (!(await getStaff())) return NOT_SIGNED_IN;

  try {
    const existing = await getExhibitionConfigById(id);
    if (!existing) return { success: false, error: 'Exhibition config not found' };

    const accessToken = await regenerateExhibitionAccessToken(id);
    revalidatePath('/admin/exhibition');
    return { success: true, accessToken };
  } catch (error: any) {
    console.error('Error regenerating exhibition token:', error);
    return { success: false, error: error.message || 'Failed to regenerate access token' };
  }
}

'use client';

import { BASE_PATH } from '@/lib/base-path';
import { useState, useEffect, use, useCallback } from 'react';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Eye, Copy, ArrowLeft, Trash2, QrCode, Download, Map as MapIcon, FileImage, Palette, Upload, BarChart3, Edit, Check, Code, LayoutTemplate, Images, Loader2, RefreshCw as RefreshCwIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  deleteViewerAction,
  updateViewerAction,
  generateNewPinAction,
  getViewerModelsWithTexturesAction,
  upload3DModelAction,
  delete3DModelAction,
  updateModelNameAction,
  updateModelFileAction
} from '@/app/actions';
import { generateArucoMarkerSVG } from '@/lib/aruco-markers';
import { getStorageThumbnailUrl } from '@/lib/file-urls';
import type { ViewerModelWithTexture } from '@/lib/types/viewer';
import { ViewerSettingsDialog } from '@/components/viewer-settings-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Viewer = {
  id: string;
  name: string;
  short_code: string | null;
  created_at: string;
  logo_url: string | null;
  settings: {
    textureCycling?: {
      enabled?: boolean;
      priorityTimeWindow?: number;
      priorityRepeatCount?: number;
      standardDisplayDuration?: number;
    };
    backgroundColor?: string;
    rotationSpeed?: number;
    showModelName?: boolean;
    showLogoInViewer?: boolean;
    ambientLightIntensity?: number;
    directionalLightIntensity?: number;
    defaultModelId?: string;
    certificateBottomImageUrl?: string;
    classroomEnabled?: boolean;
  };
  parent_viewer_id?: string | null;
};

type ModelManagementProps = {
  viewerId: string;
  viewerShortCode: string | null;
  viewerName: string;
  initialModels: ViewerModelWithTexture[];
  /** When this is a classroom (child) viewer, pass its ID to highlight classroom textures */
  classroomViewerId?: string | null;
};

type PinState = {
  success?: boolean;
  error?: string;
  pin?: string;
  message?: string;
};

type UploadModelState = {
  success?: boolean;
  error?: string;
  modelId?: string;
  message?: string;
};

// Import necessary components
import { AllTexturesDialog } from '@/components/all-textures-dialog';

/** Shows all textures uploaded via this classroom viewer, grouped by model */
function ClassroomTexturesDialog({
  open,
  onOpenChange,
  viewerName,
  classroomViewerId,
  models,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  viewerName: string;
  classroomViewerId: string;
  models: ViewerModelWithTexture[];
}) {
  const [texturesByModel, setTexturesByModel] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || models.length === 0) return;
    fetchAll();
    const iv = setInterval(() => fetchAll(true), 8000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fetchAll = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const results = await Promise.all(
        models.map(async (m) => {
          const res = await fetch(`${BASE_PATH}/api/model-textures/${m.id}?viewerId=${classroomViewerId}`);
          const data = res.ok ? await res.json() : { textures: [] };
          return { modelId: m.id, modelName: m.name, textures: (data.textures || []) as any[] };
        })
      );
      const map: Record<string, any[]> = {};
      results.forEach(({ modelId, textures }) => { map[modelId] = textures; });
      setTexturesByModel(map);
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleDelete = async (modelId: string, textureId: string) => {
    if (!confirm('Delete this texture? This cannot be undone.')) return;
    setDeletingId(textureId);
    try {
      const res = await fetch(`${BASE_PATH}/api/model-textures/${modelId}?textureId=${textureId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setTexturesByModel((prev) => ({
        ...prev,
        [modelId]: prev[modelId].filter((t) => t.id !== textureId),
      }));
    } catch {
      alert('Failed to delete texture');
    } finally {
      setDeletingId(null);
    }
  };

  const totalCount = Object.values(texturesByModel).reduce((s, ts) => s + ts.length, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle>Class Textures — {viewerName}</DialogTitle>
              <DialogDescription>
                {loading ? 'Loading…' : `${totalCount} texture${totalCount !== 1 ? 's' : ''} uploaded by this class across ${models.length} model${models.length !== 1 ? 's' : ''}`}
              </DialogDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => fetchAll()} disabled={loading} className="ml-4">
              <RefreshCwIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
          </div>
        ) : totalCount === 0 ? (
          <div className="text-center py-12 text-sm text-gray-400">No textures uploaded by this class yet</div>
        ) : (
          <div className="space-y-6">
            {models.map((model) => {
              const textures = texturesByModel[model.id] || [];
              if (textures.length === 0) return null;
              return (
                <div key={model.id}>
                  <div className="flex items-center gap-2 mb-3">
                    <h3 className="text-sm font-semibold text-gray-700">{model.name}</h3>
                    <span className="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">{textures.length}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {textures.map((texture, i) => (
                      <div key={texture.id} className="relative group rounded-lg overflow-hidden border border-gray-200 bg-gray-50">
                        <img
                          src={getStorageThumbnailUrl(texture.corrected_texture_url, { width: 300, height: 300 })}
                          alt={`Texture ${i + 1}`}
                          loading="lazy"
                          decoding="async"
                          width={300}
                          height={300}
                          className="w-full aspect-square object-cover"
                        />
                        {texture.queue_number != null && (
                          <span className="absolute top-1.5 left-1.5 text-sm font-bold bg-black/70 text-white px-2 py-0.5 rounded">
                            #{texture.queue_number}
                          </span>
                        )}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors" />
                        <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 w-7 p-0"
                            disabled={deletingId === texture.id}
                            onClick={() => handleDelete(model.id, texture.id)}
                          >
                            {deletingId === texture.id
                              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              : <Trash2 className="h-3.5 w-3.5" />}
                          </Button>
                        </div>
                        {i === 0 && (
                          <span className="absolute bottom-1.5 left-1.5 text-xs bg-green-500 text-white px-1.5 py-0.5 rounded-full font-medium">
                            Latest
                          </span>
                        )}
                        <div className="px-2 py-1.5 text-xs text-gray-500">
                          {new Date(texture.uploaded_at).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function UploadModelDialog({ 
  viewerId, 
  onSuccess 
}: { 
  viewerId: string;
  onSuccess: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, isPending] = useActionState<UploadModelState, FormData>(
    upload3DModelAction,
    {}
  );

  useEffect(() => {
    if (state.success) {
      setOpen(false);
      onSuccess();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Upload className="h-4 w-4 mr-2" />
          Upload 3D Model
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload 3D Model</DialogTitle>
          <DialogDescription>
            Upload a GLB or OBJ file. A QR code will be generated for texture uploads.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="viewerId" value={viewerId} />
          
          <div className="space-y-2">
            <Label htmlFor="modelName">Model Name</Label>
            <Input
              id="modelName"
              name="modelName"
              type="text"
              placeholder="My 3D Model"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="modelFile">3D Model File</Label>
            <Input
              id="modelFile"
              name="modelFile"
              type="file"
              accept=".glb,.gltf,.obj"
              required
            />
            <p className="text-xs text-gray-500">Supported formats: GLB, GLTF, OBJ (max 50MB)</p>
          </div>

          {state.error && (
            <div className="p-3 text-sm text-red-600 bg-red-50 rounded-md">
              {state.error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? 'Uploading...' : 'Upload Model'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ModelManagement({ viewerId, viewerShortCode, viewerName, initialModels, classroomViewerId }: ModelManagementProps) {
  const [models, setModels] = useState<ViewerModelWithTexture[]>(initialModels);

  const refreshModels = useCallback(async () => {
    try {
      const updatedModels = await getViewerModelsWithTexturesAction(viewerId);
      setModels(updatedModels);
    } catch (error) {
      console.error('Failed to refresh models:', error);
    }
  }, [viewerId]);

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <UploadModelDialog viewerId={viewerId} onSuccess={refreshModels} />
      </div>

      {models.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center border-2 border-dashed rounded-xl text-muted-foreground">
          <Upload className="h-8 w-8 mb-3 opacity-40" />
          <p className="text-sm font-medium">No 3D models yet</p>
          <p className="text-xs mt-1 opacity-70">Upload your first model to get started</p>
        </div>
      ) : (
        <div className="rounded-xl border overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-gray-50/80 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="px-4 py-3 text-left w-8">#</th>
                <th className="px-4 py-3 text-left">Model</th>
                <th className="px-4 py-3 text-left">Upload Link</th>
                <th className="px-4 py-3 text-center">Textures</th>
                <th className="px-4 py-3 text-center">Assets</th>
                <th className="px-4 py-3 text-center">UV Map</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {models.map((model, idx) => (
                <ModelRow
                  key={model.id}
                  index={idx + 1}
                  model={model}
                  viewerId={viewerId}
                  viewerName={viewerName}
                  models={models}
                  onDelete={refreshModels}
                  classroomViewerId={classroomViewerId}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function ModelRow({
  index,
  model,
  viewerId,
  viewerName,
  models,
  onDelete,
  classroomViewerId
}: {
  index: number;
  model: ViewerModelWithTexture;
  viewerId: string;
  viewerName: string;
  models: ViewerModelWithTexture[];
  onDelete: () => void;
  classroomViewerId?: string | null;
}) {
  const [showTexturesDialog, setShowTexturesDialog] = useState(false);
  const [showUVMapDialog, setShowUVMapDialog] = useState(false);
  const [showSVGTemplateDialog, setShowSVGTemplateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [uploadingUVMap, setUploadingUVMap] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [uvSvgContent, setUvSvgContent] = useState('');
  const [generatedTemplate, setGeneratedTemplate] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const generateSVGTemplate = () => {
    const markerIdBase = model.marker_id_base ?? model.order_index * 4;
    const templateWidth = 800, templateHeight = 600, markerSize = 50, textureAreaSize = 500;
    const textureAreaX = (templateWidth - textureAreaSize) / 2, textureAreaY = 70;
    let uvContent = '';
    if (uvSvgContent.trim()) {
      const match = uvSvgContent.match(/<svg[^>]*>([\s\S]*)<\/svg>/i);
      const innerContent = match ? match[1] : uvSvgContent;
      const viewBoxMatch = uvSvgContent.match(/viewBox=["']([^"']+)["']/i);
      const viewBox = viewBoxMatch ? viewBoxMatch[1] : '0 0 100 100';
      uvContent = `<svg x="${textureAreaX}" y="${textureAreaY}" width="${textureAreaSize}" height="${textureAreaSize}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet">${innerContent}</svg>`;
    }
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${templateWidth}" height="${templateHeight}" viewBox="0 0 ${templateWidth} ${templateHeight}">
  <rect width="100%" height="100%" fill="white"/>
  <text x="${templateWidth / 2}" y="30" text-anchor="middle" font-family="Arial" font-size="18" font-weight="bold">${escapeXml(model.name)}</text>
  <text x="${templateWidth / 2}" y="50" text-anchor="middle" font-family="Arial" font-size="12" fill="#666">${escapeXml(viewerName)}</text>
  <rect x="${textureAreaX}" y="${textureAreaY}" width="${textureAreaSize}" height="${textureAreaSize}" fill="#fafafa" stroke="#ddd" stroke-width="1"/>
  ${uvContent}
  <g transform="translate(${textureAreaX}, ${textureAreaY})">${generateArucoMarkerSVG(markerIdBase, markerSize)}</g>
  <g transform="translate(${textureAreaX + textureAreaSize - markerSize}, ${textureAreaY})">${generateArucoMarkerSVG(markerIdBase + 1, markerSize)}</g>
  <g transform="translate(${textureAreaX + textureAreaSize - markerSize}, ${textureAreaY + textureAreaSize - markerSize})">${generateArucoMarkerSVG(markerIdBase + 2, markerSize)}</g>
  <g transform="translate(${textureAreaX}, ${textureAreaY + textureAreaSize - markerSize})">${generateArucoMarkerSVG(markerIdBase + 3, markerSize)}</g>
  <text x="${templateWidth / 2}" y="${textureAreaY + textureAreaSize + 30}" text-anchor="middle" font-family="Arial" font-size="10" fill="#888">Color or paint the texture area. Keep all 4 corner markers visible when photographing.</text>
</svg>`;
    setGeneratedTemplate(svg);
  };

  const downloadTemplate = () => {
    if (!generatedTemplate) return;
    const blob = new Blob([generatedTemplate], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `texture-template-${model.name.replace(/[^a-zA-Z0-9-_]/g, '_')}.svg`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSvgFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => { setUvSvgContent(event.target?.result as string || ''); setGeneratedTemplate(null); };
    reader.readAsText(file);
  };

  const qrCodeUrl = `${BASE_PATH}/api/qr-code/${model.id}`;
  const textureTemplateUrl = `${BASE_PATH}/api/texture-template/${model.id}`;
  const shortLink = model.short_code && typeof window !== 'undefined'
    ? `${window.location.origin}${BASE_PATH}/u/${model.short_code}` : null;

  const handleDeleteModel = async () => {
    if (!confirm(`Are you sure you want to delete "${model.name}"? This will also delete all associated textures.`)) return;
    setIsDeleting(true);
    try {
      const formData = new FormData();
      formData.append('modelId', model.id);
      formData.append('viewerId', viewerId);
      const result = await delete3DModelAction({}, formData);
      if (result.success) { onDelete(); } else { alert(result.error || 'Failed to delete model'); }
    } catch { alert('Failed to delete model'); } finally { setIsDeleting(false); }
  };

  const copyLink = () => {
    if (!shortLink) return;
    navigator.clipboard.writeText(shortLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <>
      <tr className="hover:bg-blue-50/40 transition-colors group">
        {/* # */}
        <td className="px-4 py-3 text-xs text-gray-400 font-mono">{index}</td>

        {/* Model name + date */}
        <td className="px-4 py-3">
          <p className="font-medium text-sm text-gray-800 leading-tight">{model.name}</p>
          <p className="text-xs text-gray-400 mt-0.5">{new Date(model.created_at).toLocaleDateString()}</p>
        </td>

        {/* Upload link */}
        <td className="px-4 py-3">
          {shortLink ? (
            <div className="flex items-center gap-1.5 max-w-[220px]">
              <code className="text-xs text-blue-600 font-mono truncate flex-1">{shortLink}</code>
              <button
                onClick={copyLink}
                className="flex-shrink-0 text-gray-400 hover:text-blue-600 transition-colors"
                title="Copy link"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          ) : (
            <span className="text-xs text-gray-300">—</span>
          )}
        </td>

        {/* Textures */}
        <td className="px-4 py-3 text-center">
          <button
            onClick={() => setShowTexturesDialog(true)}
            className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition-colors
              hover:bg-green-50 hover:border-green-300 hover:text-green-700
              border-gray-200 text-gray-500"
          >
            <Palette className="h-3 w-3" />
            {model.latest_texture
              ? new Date(model.latest_texture.uploaded_at).toLocaleDateString()
              : 'None'}
          </button>
        </td>

        {/* Assets: QR + Template + SVG + ArUco */}
        <td className="px-4 py-3">
          <div className="flex items-center gap-1 justify-center">
            <a href={qrCodeUrl} download={`qr-${model.id}.png`} title="Download QR Code">
              <button className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-800 transition-colors">
                <QrCode className="h-4 w-4" />
              </button>
            </a>
            <a href={textureTemplateUrl} download={`template-${model.id}.html`} title="Download Template">
              <button className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-800 transition-colors">
                <Download className="h-4 w-4" />
              </button>
            </a>
            <button
              title="Generate SVG Template"
              onClick={() => { setUvSvgContent(''); setGeneratedTemplate(null); setShowSVGTemplateDialog(true); }}
              className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-800 transition-colors"
            >
              <FileImage className="h-4 w-4" />
            </button>
            <a href={`${BASE_PATH}/api/aruco-markers/${model.id}?format=svg`} download title="Download ArUco SVG">
              <button className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-800 transition-colors">
                <Code className="h-4 w-4" />
              </button>
            </a>
          </div>
        </td>

        {/* UV Map */}
        <td className="px-4 py-3 text-center">
          <button
            onClick={() => setShowUVMapDialog(true)}
            className={[
              'inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition-colors',
              model.uv_map_url
                ? 'border-purple-200 text-purple-600 hover:bg-purple-50'
                : 'border-gray-200 text-gray-400 hover:bg-gray-50',
            ].join(' ')}
            title="Manage UV Map"
          >
            <MapIcon className="h-3 w-3" />
            {model.uv_map_url ? 'View' : 'Upload'}
          </button>
        </td>

        {/* Actions: Edit + Delete */}
        <td className="px-4 py-3">
          <div className="flex items-center gap-1 justify-end">
            <Button
              variant="ghost" size="sm"
              className="h-8 w-8 p-0 text-blue-500 hover:text-blue-700 hover:bg-blue-50"
              onClick={() => setShowEditDialog(true)}
              title="Edit model"
            >
              <Edit className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost" size="sm"
              className="h-8 w-8 p-0 text-red-400 hover:text-red-700 hover:bg-red-50"
              onClick={handleDeleteModel}
              disabled={isDeleting}
              title="Delete model"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </td>
      </tr>

      {/* --- Dialogs (unchanged logic) --- */}
      <AllTexturesDialog
        open={showTexturesDialog}
        onOpenChange={setShowTexturesDialog}
        modelId={model.id}
        modelName={model.name}
        models={models}
        onTextureDeleted={onDelete}
        onTextureMoved={onDelete}
        filterViewerId={classroomViewerId ?? undefined}
      />

      <Dialog open={showUVMapDialog} onOpenChange={setShowUVMapDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>UV Map — {model.name}</DialogTitle>
            <DialogDescription>
              Upload a UV map image (PNG, JPG, or SVG). SVG format is recommended.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {model.uv_map_url && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Current UV Map</p>
                {model.uv_map_url.toLowerCase().endsWith('.svg') ? (
                  <object data={model.uv_map_url} type="image/svg+xml" className="w-full h-64 rounded-md border bg-gray-50">
                    <img src={model.uv_map_url} alt="UV Map" className="w-full rounded-md border bg-gray-50" />
                  </object>
                ) : (
                  <img src={model.uv_map_url} alt="UV Map" className="w-full rounded-md border bg-gray-50" />
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="uvMapFile">Upload New UV Map</Label>
              <Input id="uvMapFile" type="file" accept=".svg,.png,.jpg,.jpeg,.webp,.gif"
                onChange={async (e) => {
                  const file = e.target.files?.[0]; if (!file) return;
                  setUploadingUVMap(true);
                  try {
                    const formData = new FormData();
                    formData.append('modelId', model.id);
                    formData.append('file', file);
                    const response = await fetch(`${BASE_PATH}/api/upload-uv-map`, { method: 'POST', body: formData });
                    if (!response.ok) throw new Error('Upload failed');
                    const result = await response.json();
                    if (result.success) { setShowUVMapDialog(false); onDelete(); }
                  } catch { alert('Failed to upload UV map'); } finally { setUploadingUVMap(false); }
                }}
                disabled={uploadingUVMap}
              />
              {uploadingUVMap && <p className="text-sm text-muted-foreground">Uploading...</p>}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showSVGTemplateDialog} onOpenChange={setShowSVGTemplateDialog}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Generate SVG Template — {model.name}</DialogTitle>
            <DialogDescription>
              Paste your UV map SVG content or upload an SVG file to generate a template with ArUco markers.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="svgFileInput">Upload SVG File</Label>
              <Input id="svgFileInput" type="file" accept=".svg" onChange={handleSvgFileSelect} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="uvSvgContent">Or Paste SVG Content</Label>
              <textarea id="uvSvgContent" className="w-full h-32 p-2 border rounded-md font-mono text-xs"
                placeholder="<svg>...</svg>" value={uvSvgContent}
                onChange={(e) => { setUvSvgContent(e.target.value); setGeneratedTemplate(null); }}
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={generateSVGTemplate}>Generate Template</Button>
              {generatedTemplate && (
                <Button onClick={downloadTemplate} variant="outline">
                  <Download className="h-4 w-4 mr-2" />Download SVG
                </Button>
              )}
            </div>
            {generatedTemplate && (
              <div className="space-y-2">
                <Label>Preview</Label>
                <div className="w-full border rounded-md bg-gray-50 overflow-auto"
                  dangerouslySetInnerHTML={{ __html: generatedTemplate }} />
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <EditModelDialog
        model={model}
        onSuccess={onDelete}
        open={showEditDialog}
        onOpenChange={setShowEditDialog}
      />
    </>
  );
}

function EditModelDialog({
  model,
  onSuccess,
  open,
  onOpenChange
}: {
  model: ViewerModelWithTexture;
  onSuccess: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [nameState, nameAction, isNamePending] = useActionState<any, FormData>(
    updateModelNameAction,
    {}
  );
  const [fileState, fileAction, isFilePending] = useActionState<any, FormData>(
    updateModelFileAction,
    {}
  );

  useEffect(() => {
    if (nameState.success) {
      onSuccess();
    }
  }, [nameState, onSuccess]);

  useEffect(() => {
    if (fileState.success) {
      onSuccess();
    }
  }, [fileState, onSuccess]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit 3D Model</DialogTitle>
          <DialogDescription>
            Update the model name or replace the 3D model file.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Update Name Form */}
          <form action={nameAction} className="space-y-4">
            <input type="hidden" name="modelId" value={model.id} />
            
            <div className="space-y-2">
              <Label htmlFor="modelName">Model Name</Label>
              <Input
                id="modelName"
                name="modelName"
                type="text"
                defaultValue={model.name}
                placeholder="My 3D Model"
                required
              />
            </div>

            {nameState.error && (
              <div className="p-3 text-sm text-red-600 bg-red-50 rounded-md">
                {nameState.error}
              </div>
            )}
            {nameState.success && (
              <div className="p-3 text-sm text-green-600 bg-green-50 rounded-md">
                {nameState.message}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isNamePending}>
              {isNamePending ? 'Updating...' : 'Update Name'}
            </Button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-muted-foreground">Or</span>
            </div>
          </div>

          {/* Replace File Form */}
          <form action={fileAction} className="space-y-4">
            <input type="hidden" name="modelId" value={model.id} />
            
            <div className="space-y-2">
              <Label htmlFor="modelFile">Replace 3D Model File</Label>
              <Input
                id="modelFile"
                name="modelFile"
                type="file"
                accept=".glb,.gltf,.obj"
                required
              />
              <p className="text-xs text-gray-500">
                Current: {model.model_file_url.split('/').pop()}
              </p>
              <p className="text-xs text-gray-500">Supported: GLB, GLTF, OBJ (max 50MB)</p>
            </div>

            {fileState.error && (
              <div className="p-3 text-sm text-red-600 bg-red-50 rounded-md">
                {fileState.error}
              </div>
            )}
            {fileState.success && (
              <div className="p-3 text-sm text-green-600 bg-green-50 rounded-md">
                {fileState.message}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isFilePending}>
              {isFilePending ? 'Uploading...' : 'Replace File'}
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const KLASE_LANG_OPTIONS = [
  { code: 'lv', flag: '🇱🇻', label: 'Latviešu' },
  { code: 'en', flag: '🇬🇧', label: 'English' },
  { code: 'lt', flag: '🇱🇹', label: 'Lietuvių' },
] as const;

/** Re-download worksheets for an existing classroom viewer in any supported language */
function KlaseWorksheetsPanel({ viewerId, viewerName, hasPin }: { viewerId: string; viewerName: string; hasPin: boolean }) {
  const [lang, setLang] = useState<string>('lv');
  const [template, setTemplate] = useState<'klase' | 'parent'>('klase');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);

  const endpoint = (format: 'pdf' | 'html') =>
    `${BASE_PATH}/api/admin/klase/${viewerId}/worksheets?lang=${lang}&format=${format}&template=${template}`;

  async function downloadPdf() {
    setPdfLoading(true);
    try {
      const res = await fetch(endpoint('pdf'));
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as any).error || 'PDF generation failed');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${viewerName.replace(/[^a-zA-Z0-9-_ ]/g, '').trim() || 'worksheets'}-${lang}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err.message || 'PDF generation failed');
    } finally {
      setPdfLoading(false);
    }
  }

  async function openPrint() {
    // Open the window synchronously so popup blockers allow it
    const win = window.open('', '_blank');
    if (!win) return;
    setPrintLoading(true);
    try {
      const res = await fetch(endpoint('html'));
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as any).error || 'Worksheet generation failed');
      }
      win.document.write(await res.text());
      win.document.close();
      setTimeout(() => win.print(), 800);
    } catch (err: any) {
      win.close();
      alert(err.message || 'Worksheet generation failed');
    } finally {
      setPrintLoading(false);
    }
  }

  return (
    <div className="rounded-xl border bg-white">
      <div className="flex items-center justify-between px-5 py-3 border-b">
        <h2 className="font-semibold text-sm">Worksheets</h2>
      </div>
      <div className="p-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-1.5">
          {KLASE_LANG_OPTIONS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLang(l.code)}
              className={[
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors',
                lang === l.code
                  ? 'bg-blue-500 text-white border-blue-500'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300',
              ].join(' ')}
            >
              <span className="text-base leading-none">{l.flag}</span>
              {l.label}
            </button>
          ))}
        </div>
        <select
          value={template}
          onChange={(e) => setTemplate(e.target.value as 'klase' | 'parent')}
          className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs bg-white text-gray-700"
          title="Which worksheet template to use"
        >
          <option value="klase">This klase&apos;s template</option>
          <option value="parent">Museum viewer&apos;s template</option>
        </select>
        <div className="flex gap-1.5 ml-auto">
          <Button variant="outline" size="sm" onClick={openPrint} disabled={printLoading}>
            {printLoading ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Eye className="h-3.5 w-3.5 mr-1.5" />}
            Open &amp; print
          </Button>
          <Button size="sm" onClick={downloadPdf} disabled={pdfLoading}>
            {pdfLoading ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Download className="h-3.5 w-3.5 mr-1.5" />}
            {pdfLoading ? 'Generating PDF…' : 'Download PDF'}
          </Button>
        </div>
        {!hasPin && (
          <p className="w-full text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
            The PIN for this klase is not available, so the instruction page will show a placeholder.
            Generate a new PIN in settings to include it (this logs out open classroom displays).
          </p>
        )}
      </div>
    </div>
  );
}

export default function ViewerDetailPage({ params }: { params: Promise<{ viewerId: string }> }) {
  const { viewerId } = use(params);
  const router = useRouter();
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [models, setModels] = useState<ViewerModelWithTexture[]>([]);
  const [currentPin, setCurrentPin] = useState<string | null>(null);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [showLogoDialog, setShowLogoDialog] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [showClassroomTexturesDialog, setShowClassroomTexturesDialog] = useState(false);

  const [deleteState, deleteAction, isDeleting] = useActionState<any, FormData>(deleteViewerAction, {});
  const [updateState, updateAction, isUpdating] = useActionState<any, FormData>(updateViewerAction, {});
  const [pinState, pinAction] = useActionState<PinState, FormData>(generateNewPinAction, {});

  // Fetch viewer data
  useEffect(() => {
    const fetchViewerData = async () => {
      try {
        // Fetch viewer details
        const response = await fetch(`${BASE_PATH}/api/viewers/${viewerId}`);
        if (!response.ok) throw new Error('Failed to fetch viewer');
        const viewerData = await response.json();
        setViewer(viewerData);
        setEditedName(viewerData.name);

        // Fetch models
        const modelsData = await getViewerModelsWithTexturesAction(viewerId);
        setModels(modelsData);

        // Fetch current PIN
        const { getCurrentPinAction } = await import('@/app/actions');
        const pinResult = await getCurrentPinAction(viewerId);
        if (pinResult.success && pinResult.pin) {
          setCurrentPin(pinResult.pin);
        }
      } catch (error) {
        console.error('Error fetching viewer data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchViewerData();
  }, [viewerId]);

  // Handle delete success
  useEffect(() => {
    if (deleteState.success) {
      router.push('/admin/viewers');
    }
  }, [deleteState.success, router]);

  // Handle update success
  useEffect(() => {
    if (updateState.success) {
      setShowEditDialog(false);
      window.location.reload();
    }
  }, [updateState.success]);

  // Store PIN when generated
  useEffect(() => {
    if (pinState.pin) {
      setCurrentPin(pinState.pin);
    }
  }, [pinState.pin]);

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <p>Loading...</p>
      </div>
    );
  }

  if (!viewer) {
    return (
      <div className="container mx-auto p-6">
        <p>Viewer not found</p>
      </div>
    );
  }

  const viewerUrl = typeof window !== 'undefined' 
    ? `${window.location.origin}${BASE_PATH}/v/${viewer.short_code || viewer.id}`
    : `/v/${viewer.short_code || viewer.id}`;

  return (
    <div className="container mx-auto p-6 space-y-4">

      {/* ── Compact header bar ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
          <Link href="/admin/viewers">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Viewers
          </Link>
        </Button>
        <span className="text-muted-foreground">/</span>
        <h1 className="text-xl font-bold">{viewer.name}</h1>
        <span className="text-xs text-gray-400 font-mono bg-gray-100 px-2 py-0.5 rounded">
          {viewer.short_code || viewer.id.slice(0, 8)}
        </span>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {!viewer.parent_viewer_id && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/teacher-survey?viewerId=${viewer.id}`}>
                <BarChart3 className="h-3.5 w-3.5 mr-1.5" />Teacher Survey
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/viewers/${viewer.id}/worksheet-builder`}>
              <LayoutTemplate className="h-3.5 w-3.5 mr-1.5" />Worksheet Builder
            </Link>
          </Button>
          <Button asChild variant="default" size="sm">
            <a href={viewerUrl} target="_blank" rel="noopener noreferrer">
              <Eye className="h-3.5 w-3.5 mr-1.5" />Open
            </a>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowEditDialog(true)}>
            <Edit className="h-3.5 w-3.5 mr-1.5" />Rename
          </Button>
          <form action={deleteAction}>
            <input type="hidden" name="viewerId" value={viewer.id} />
            <Button variant="destructive" size="sm" type="submit"
              onClick={(e) => { if (!confirm('Delete this viewer?')) e.preventDefault(); }}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      </div>

      {/* ── Info + logo + settings row ── */}
      <div className="rounded-xl border bg-white">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] divide-y md:divide-y-0 md:divide-x">

          {/* Left: key-value grid */}
          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-3">

            {/* Viewer URL – spans full width */}
            <div className="col-span-2 sm:col-span-3 lg:col-span-4">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">Viewer URL</p>
              <div className="flex items-center gap-2">
                <code className="text-xs text-blue-600 font-mono bg-blue-50 border border-blue-100 px-2.5 py-1 rounded-lg flex-1 truncate">
                  {viewerUrl}
                </code>
                <button
                  onClick={() => navigator.clipboard.writeText(viewerUrl)}
                  className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors"
                  title="Copy URL"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-0.5">ID</p>
              <p className="text-xs font-mono text-gray-600 truncate">{viewer.id.slice(0, 12)}…</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-0.5">Short code</p>
              <p className="text-xs font-mono text-gray-600">{viewer.short_code || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-0.5">Models</p>
              <p className="text-xs text-gray-600">{models.length}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-0.5">Created</p>
              <p className="text-xs text-gray-600">{new Date(viewer.created_at).toLocaleDateString()}</p>
            </div>
          </div>

          {/* Right: logo + settings */}
          <div className="p-4 flex flex-row md:flex-col items-center md:items-start gap-4 min-w-[160px]">
            {/* Logo */}
            <div className="flex flex-col items-center gap-2">
              {viewer.logo_url ? (
                <img src={viewer.logo_url} alt="Logo"
                  className="h-12 w-auto max-w-[100px] object-contain border rounded-lg p-1.5 bg-gray-50" />
              ) : (
                <div className="h-12 w-[100px] flex items-center justify-center border-2 border-dashed rounded-lg text-gray-300 text-[10px]">
                  No logo
                </div>
              )}
              <button
                onClick={() => setShowLogoDialog(true)}
                className="text-[10px] text-blue-600 hover:underline"
              >
                {viewer.logo_url ? 'Change' : 'Upload logo'}
              </button>
            </div>

            {/* Settings */}
            <ViewerSettingsDialog
              viewerId={viewer.id}
              currentSettings={viewer.settings.textureCycling}
              rotationSpeed={viewer.settings.rotationSpeed}
              backgroundColor={viewer.settings.backgroundColor}
              showModelName={viewer.settings.showModelName}
              showLogoInViewer={viewer.settings.showLogoInViewer}
              ambientLightIntensity={viewer.settings.ambientLightIntensity}
              directionalLightIntensity={viewer.settings.directionalLightIntensity}
              defaultModelId={viewer.settings.defaultModelId}
              certificateBottomImageUrl={viewer.settings.certificateBottomImageUrl}
              classroomEnabled={viewer.settings.classroomEnabled}
              models={models}
              currentPin={currentPin}
              onGeneratePin={async () => {
                const formData = new FormData();
                formData.append('viewerId', viewer.id);
                await generateNewPinAction({}, formData);
                window.location.reload();
              }}
            />
          </div>
        </div>
      </div>

      {/* ── Klase worksheets (classroom viewers only) ── */}
      {viewer.parent_viewer_id && (
        <KlaseWorksheetsPanel viewerId={viewer.id} viewerName={viewer.name} hasPin={!!currentPin} />
      )}

      {/* ── 3D Models ── */}
      <div className="rounded-xl border bg-white">
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <h2 className="font-semibold text-sm">3D Models</h2>
          {viewer.parent_viewer_id && models.length > 0 && (
            <button
              onClick={() => setShowClassroomTexturesDialog(true)}
              className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-800 hover:bg-blue-50 px-2.5 py-1 rounded-md transition-colors"
            >
              <Images className="h-3.5 w-3.5" />
              All class textures
            </button>
          )}
        </div>
        <div className="p-4">
          <ModelManagement
            viewerId={viewer.id}
            viewerShortCode={viewer.short_code}
            viewerName={viewer.name}
            initialModels={models}
            classroomViewerId={viewer.parent_viewer_id ? viewer.id : null}
          />
        </div>
      </div>


      {/* ── Classroom all-textures dialog ── */}
      {viewer.parent_viewer_id && (
        <ClassroomTexturesDialog
          open={showClassroomTexturesDialog}
          onOpenChange={setShowClassroomTexturesDialog}
          viewerName={viewer.name}
          classroomViewerId={viewer.id}
          models={models}
        />
      )}

      {/* Edit Viewer Dialog */}
      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Viewer</DialogTitle>
            <DialogDescription>
              Update viewer settings
            </DialogDescription>
          </DialogHeader>
          <form action={updateAction} className="space-y-4">
            <input type="hidden" name="viewerId" value={viewer.id} />
            
            <div className="space-y-2">
              <Label htmlFor="name">Viewer Name</Label>
              <Input
                id="name"
                name="name"
                value={editedName}
                onChange={(e) => setEditedName(e.target.value)}
                placeholder="Enter viewer name"
                required
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)}>
                Cancel
              </Button>
              <Button type="submit">
                Save Changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Logo Upload Dialog */}
      <Dialog open={showLogoDialog} onOpenChange={setShowLogoDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Viewer Logo</DialogTitle>
            <DialogDescription>
              Upload a logo to display in the bottom-right corner of the viewer. Recommended: PNG with transparent background, max 200px height.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {viewer.logo_url && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Current Logo</p>
                <img
                  src={viewer.logo_url}
                  alt="Current Logo"
                  className="h-20 w-auto object-contain border rounded p-2 bg-gray-50"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    if (!confirm('Remove the current logo?')) return;
                    
                    try {
                      const response = await fetch(`${BASE_PATH}/api/remove-viewer-logo`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ viewerId: viewer.id })
                      });

                      if (!response.ok) throw new Error('Failed to remove logo');

                      window.location.reload();
                    } catch (error) {
                      console.error('Failed to remove logo:', error);
                      alert('Failed to remove logo');
                    }
                  }}
                >
                  Remove Logo
                </Button>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="logoFile">Upload New Logo</Label>
              <Input
                id="logoFile"
                type="file"
                accept=".svg,.png,.jpg,.jpeg,.webp,.gif"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;

                  setUploadingLogo(true);
                  try {
                    const formData = new FormData();
                    formData.append('viewerId', viewer.id);
                    formData.append('file', file);

                    const response = await fetch(`${BASE_PATH}/api/upload-viewer-logo`, {
                      method: 'POST',
                      body: formData
                    });

                    if (!response.ok) throw new Error('Upload failed');

                    const result = await response.json();
                    if (result.success) {
                      setShowLogoDialog(false);
                      window.location.reload();
                    }
                  } catch (error) {
                    console.error('Failed to upload logo:', error);
                    alert('Failed to upload logo');
                  } finally {
                    setUploadingLogo(false);
                  }
                }}
                disabled={uploadingLogo}
              />
              {uploadingLogo && <p className="text-sm text-muted-foreground">Uploading...</p>}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

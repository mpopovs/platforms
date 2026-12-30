'use client';

import { BASE_PATH } from '@/lib/base-path';
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Trash2, Loader2, MoveRight, RefreshCw } from 'lucide-react';
import { getStorageThumbnailUrl } from '@/lib/file-urls';

interface Texture {
  id: string;
  model_id: string;
  corrected_texture_url: string;
  original_photo_url: string;
  uploaded_at: string;
  upload_source_viewer_id?: string | null;
  queue_number?: number | null;
}

interface AllTexturesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modelId: string;
  modelName: string;
  models: Array<{ id: string; name: string }>;
  onTextureDeleted?: () => void;
  onTextureMoved?: () => void;
  /** When set (classroom viewer), only show textures uploaded via this viewer */
  filterViewerId?: string;
}

export function AllTexturesDialog({
  open,
  onOpenChange,
  modelId,
  modelName,
  models,
  onTextureDeleted,
  onTextureMoved,
  filterViewerId
}: AllTexturesDialogProps) {
  const [textures, setTextures] = useState<Texture[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ texture: Texture; x: number; y: number } | null>(null);
  const [textureToMove, setTextureToMove] = useState<Texture | null>(null);
  const [targetModelId, setTargetModelId] = useState('');
  const [movingId, setMovingId] = useState<string | null>(null);

  const targetModels = models.filter((model) => model.id !== modelId);

  // Fetch textures when dialog opens
  useEffect(() => {
    if (open) {
      fetchTextures();
      
      // Auto-refresh every 5 seconds while dialog is open
      const interval = setInterval(() => {
        fetchTextures(true); // Silent refresh
      }, 5000);
      
      return () => clearInterval(interval);
    }
}, [open, modelId, filterViewerId]);

  const fetchTextures = async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const url = filterViewerId
        ? `${BASE_PATH}/api/model-textures/${modelId}?viewerId=${filterViewerId}`
        : `${BASE_PATH}/api/model-textures/${modelId}`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error('Failed to fetch textures');
      }
      const data = await response.json();
      setTextures(data.textures || []);
    } catch (error) {
      console.error('Error fetching textures:', error);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchTextures();
    setRefreshing(false);
  };

  const handleDelete = async (textureId: string) => {
    if (!confirm('Delete this texture? This action cannot be undone.')) {
      return;
    }

    setDeletingId(textureId);
    try {
      const response = await fetch(
        `${BASE_PATH}/api/model-textures/${modelId}?textureId=${textureId}`,
        {
          method: 'DELETE',
        }
      );

      if (!response.ok) {
        throw new Error('Failed to delete texture');
      }

      // Remove from local state
      setTextures((prev) => prev.filter((t) => t.id !== textureId));

      // Notify parent to refresh
      onTextureDeleted?.();
    } catch (error) {
      console.error('Error deleting texture:', error);
      alert('Failed to delete texture');
    } finally {
      setDeletingId(null);
    }
  };

  const handleMove = async () => {
    if (!textureToMove || !targetModelId) return;

    setMovingId(textureToMove.id);
    try {
      const response = await fetch(`${BASE_PATH}/api/model-textures/${modelId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ textureId: textureToMove.id, targetModelId }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to move texture');
      }

      setTextures((previous) => previous.filter((texture) => texture.id !== textureToMove.id));
      setTextureToMove(null);
      setTargetModelId('');
      onTextureMoved?.();
    } catch (error) {
      console.error('Error moving texture:', error);
      alert(error instanceof Error ? error.message : 'Failed to move texture');
    } finally {
      setMovingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto" onClick={() => setContextMenu(null)}>
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle>All Textures for {modelName}</DialogTitle>
              <DialogDescription>
                {filterViewerId ? 'Textures uploaded by this class' : 'View and manage all textures uploaded for this model'}
              </DialogDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="ml-4"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
          </div>
        ) : textures.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            No textures uploaded yet
          </div>
        ) : (
          <div className="space-y-6">
            {textures.map((texture, index) => (
              <div
                key={texture.id}
                className="border rounded-lg p-4 space-y-4 bg-gray-50"
                onContextMenu={(event) => {
                  event.preventDefault();
                  // Position relative to DialogContent (its transform makes it the containing
                  // block for fixed/absolute descendants), adjusted for its own scroll offset.
                  const container = event.currentTarget.closest('[data-slot="dialog-content"]') as HTMLElement | null;
                  const rect = container?.getBoundingClientRect();
                  const scrollLeft = container?.scrollLeft ?? 0;
                  const scrollTop = container?.scrollTop ?? 0;
                  const localX = (rect ? event.clientX - rect.left : event.clientX) + scrollLeft;
                  const localY = (rect ? event.clientY - rect.top : event.clientY) + scrollTop;
                  setContextMenu({
                    texture,
                    x: Math.max(8, Math.min(localX, (rect?.width ?? window.innerWidth) - 224 + scrollLeft)),
                    y: Math.max(8, Math.min(localY, (rect?.height ?? window.innerHeight) - 48 + scrollTop)),
                  });
                }}
                title="Right-click to move this texture"
              >
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold">
                      {texture.queue_number != null ? `#${texture.queue_number}` : `Texture #${textures.length - index}`}
                      {index === 0 && (
                        <span className="ml-2 text-xs font-normal text-green-600 bg-green-50 px-2 py-0.5 rounded">
                          Latest
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-gray-500">
                      Uploaded: {new Date(texture.uploaded_at).toLocaleString()}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(texture.id)}
                    disabled={deletingId === texture.id}
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    {deletingId === texture.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Trash2 className="h-4 w-4 mr-1" />
                        Delete
                      </>
                    )}
                  </Button>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-gray-700">
                    Processed Texture
                  </p>
                  <div className="relative">
                    <img
                      src={getStorageThumbnailUrl(texture.corrected_texture_url, { width: 800, quality: 70 })}
                      alt="Processed texture"
                      loading="lazy"
                      decoding="async"
                      className="w-full rounded-md border border-gray-200 bg-white"
                    />
                    {texture.queue_number != null && (
                      <span className="absolute top-2 left-2 text-base font-bold bg-black/70 text-white px-2.5 py-1 rounded">
                        #{texture.queue_number}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {textures.length > 0 && (
          <div className="text-xs text-gray-500 text-center pt-2 border-t">
            Total: {textures.length} texture{textures.length !== 1 ? 's' : ''}
          </div>
        )}

        {contextMenu && (
          <div
            role="menu"
            className="absolute z-[60] w-52 rounded-md border bg-white p-1 shadow-lg"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              role="menuitem"
              disabled={targetModels.length === 0}
              className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-400"
              onClick={() => {
                setTextureToMove(contextMenu.texture);
                setContextMenu(null);
              }}
            >
              <MoveRight className="h-4 w-4" />
              {targetModels.length === 0 ? 'No other objects available' : 'Move to another object'}
            </button>
          </div>
        )}
      </DialogContent>

      <Dialog open={Boolean(textureToMove)} onOpenChange={(open) => {
        if (!open && !movingId) {
          setTextureToMove(null);
          setTargetModelId('');
        }
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Move texture</DialogTitle>
            <DialogDescription>Select the object that should use this texture.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <select
              aria-label="Target object"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={targetModelId}
              onChange={(event) => setTargetModelId(event.target.value)}
            >
              <option value="">Choose an object</option>
              {targetModels.map((model) => (
                <option key={model.id} value={model.id}>{model.name}</option>
              ))}
            </select>
            <Button className="w-full" onClick={handleMove} disabled={!targetModelId || movingId !== null}>
              {movingId ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoveRight className="h-4 w-4 mr-2" />}
              {movingId ? 'Moving...' : 'Move texture'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

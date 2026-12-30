'use client';

import { BASE_PATH } from '@/lib/base-path';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Settings, Save, Eye, RefreshCw } from 'lucide-react';
import type { TextureCyclingSettings, ViewerModelRow } from '@/lib/types/viewer';

interface ViewerSettingsDialogProps {
  viewerId: string;
  currentSettings?: TextureCyclingSettings;
  defaultModelId?: string;
  rotationSpeed?: number;
  backgroundColor?: string;
  showModelName?: boolean;
  ambientLightIntensity?: number;
  directionalLightIntensity?: number;
  models?: ViewerModelRow[];
  onSave?: () => void;
  currentPin?: string | null;
  onGeneratePin?: () => Promise<void>;
  certificateBottomImageUrl?: string;
  showLogoInViewer?: boolean;
  classroomEnabled?: boolean;
}

export function ViewerSettingsDialog({
  viewerId,
  currentSettings,
  defaultModelId: initialDefaultModelId,
  rotationSpeed: initialRotationSpeed,
  backgroundColor: initialBackgroundColor,
  showModelName: initialShowModelName,
  ambientLightIntensity: initialAmbientLightIntensity,
  directionalLightIntensity: initialDirectionalLightIntensity,
  models = [],
  onSave,
  currentPin,
  onGeneratePin,
  certificateBottomImageUrl: initialCertificateBottomImageUrl,
  showLogoInViewer: initialShowLogoInViewer,
  classroomEnabled: initialClassroomEnabled = false
}: ViewerSettingsDialogProps) {
  const [open, setOpen] = useState(false);
  
  // Texture Cycling Settings
  const [enabled, setEnabled] = useState(currentSettings?.enabled ?? true);
  const [priorityTimeWindow, setPriorityTimeWindow] = useState(currentSettings?.priorityTimeWindow ?? 2);
  const [priorityRepeatCount, setPriorityRepeatCount] = useState(currentSettings?.priorityRepeatCount ?? 6);
  const [standardDisplayDuration, setStandardDisplayDuration] = useState(currentSettings?.standardDisplayDuration ?? 5);
  
  // Certificate Settings
  const [certificateBottomImageUrl, setCertificateBottomImageUrl] = useState(initialCertificateBottomImageUrl || '');
  
  // Display Settings
  const [rotationSpeed, setRotationSpeed] = useState(initialRotationSpeed ?? 0.5);
  const [backgroundColor, setBackgroundColor] = useState(initialBackgroundColor ?? '#000000');
  const [showModelName, setShowModelName] = useState(initialShowModelName ?? true);
  const [showLogoInViewer, setShowLogoInViewer] = useState(initialShowLogoInViewer ?? true);
  const [ambientLightIntensity, setAmbientLightIntensity] = useState(initialAmbientLightIntensity ?? 0.6);
  const [directionalLightIntensity, setDirectionalLightIntensity] = useState(initialDirectionalLightIntensity ?? 0.8);
  
  const [defaultModelId, setDefaultModelId] = useState<string>(initialDefaultModelId || (models[0]?.id ?? ''));

  // Classroom Settings
  const [classroomEnabled, setClassroomEnabled] = useState(initialClassroomEnabled);
  
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [showPin, setShowPin] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setSuccess(false);

    try {
      const settings: TextureCyclingSettings = {
        enabled,
        priorityTimeWindow,
        priorityRepeatCount,
        standardDisplayDuration
      };

      const response = await fetch(`${BASE_PATH}/api/update-viewer-settings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          viewerId,
          textureCycling: settings,
          rotationSpeed,
          backgroundColor,
          showModelName,
          ambientLightIntensity,
          directionalLightIntensity,
          defaultModelId,
          certificateBottomImageUrl,
          showLogoInViewer,
          classroomEnabled
        })
      });

      if (!response.ok) {
        throw new Error('Failed to save settings');
      }

      setSuccess(true);
      setTimeout(() => {
        setOpen(false);
        if (onSave) onSave();
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Settings className="h-3 w-3 mr-2" />
          Settings
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Viewer Settings</DialogTitle>
          <DialogDescription>
            Configure texture cycling and display behavior
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Texture Cycling Section */}
          <div className="space-y-4 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm">Texture Cycling Mode</h3>
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="enabled"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="rounded"
                />
                <Label htmlFor="enabled" className="font-normal cursor-pointer text-sm">
                  Enabled
                </Label>
              </div>
            </div>

            {enabled && (
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label htmlFor="priorityTimeWindow" className="text-xs">
                    Priority Time Window (hours)
                  </Label>
                  <Input
                    id="priorityTimeWindow"
                    type="number"
                    min="0.5"
                    max="24"
                    step="0.5"
                    value={priorityTimeWindow}
                    onChange={(e) => setPriorityTimeWindow(parseFloat(e.target.value))}
                    className="h-9"
                  />
                  <p className="text-xs text-gray-500">
                    Textures uploaded within this time are considered "recent"
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="priorityRepeatCount" className="text-xs">
                    Priority Repeat Count
                  </Label>
                  <Input
                    id="priorityRepeatCount"
                    type="number"
                    min="1"
                    max="20"
                    step="1"
                    value={priorityRepeatCount}
                    onChange={(e) => setPriorityRepeatCount(parseInt(e.target.value))}
                    className="h-9"
                  />
                  <p className="text-xs text-gray-500">
                    How many times to show recent textures before cycling all
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="standardDisplayDuration" className="text-xs">
                    Display Duration (seconds)
                  </Label>
                  <Input
                    id="standardDisplayDuration"
                    type="number"
                    min="1"
                    max="60"
                    step="1"
                    value={standardDisplayDuration}
                    onChange={(e) => setStandardDisplayDuration(parseInt(e.target.value))}
                    className="h-9"
                  />
                  <p className="text-xs text-gray-500">
                    How long to display each texture
                  </p>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
                  <p className="text-xs text-blue-900">
                    <strong>How it works:</strong> Recent textures (uploaded within the time window) will be shown {priorityRepeatCount}x, 
                    then the display will cycle through all textures from all models.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Certificate Settings Section */}
          <div className="space-y-4 p-4 border rounded-lg">
            <div>
              <h3 className="font-semibold text-sm">Certificate Settings</h3>
              <p className="text-xs text-gray-500">Customize the certificate appearance</p>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="certificateBottomImageUrl" className="text-xs">
                Certificate Bottom Image URL
              </Label>
              <Input
                id="certificateBottomImageUrl"
                type="text"
                placeholder="/pm-story.svg (default)"
                value={certificateBottomImageUrl}
                onChange={(e) => setCertificateBottomImageUrl(e.target.value)}
                className="h-9"
              />
              <p className="text-xs text-gray-500">
                Image displayed below the certificate. Use absolute URL or path from /public folder (e.g., /pm-story.svg)
              </p>
            </div>
          </div>

          {/* Display Settings Section */}
          <div className="space-y-4 p-4 border rounded-lg">
            <h3 className="font-semibold text-sm">Display Settings</h3>
            
            <div className="space-y-2">
              <Label htmlFor="rotationSpeed" className="text-xs">
                Model Rotation Speed
              </Label>
              <Input
                id="rotationSpeed"
                type="number"
                min="0"
                max="3"
                step="0.1"
                value={rotationSpeed}
                onChange={(e) => setRotationSpeed(parseFloat(e.target.value))}
                className="h-9"
              />
              <p className="text-xs text-gray-500">
                How fast the 3D model rotates (0 = no rotation, 0.5 = default, 3 = fast)
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="backgroundColor" className="text-xs">
                Background Color
              </Label>
              <div className="flex gap-2">
                <Input
                  id="backgroundColor"
                  type="color"
                  value={backgroundColor}
                  onChange={(e) => setBackgroundColor(e.target.value)}
                  className="h-9 w-16 p-1 cursor-pointer"
                />
                <Input
                  type="text"
                  value={backgroundColor}
                  onChange={(e) => setBackgroundColor(e.target.value)}
                  placeholder="#000000"
                  className="h-9 flex-1 font-mono"
                />
              </div>
              <p className="text-xs text-gray-500">
                Viewer background color (hex code)
              </p>
            </div>

            <div className="flex items-center space-x-2 pt-2">
              <input
                type="checkbox"
                id="showModelName"
                checked={showModelName}
                onChange={(e) => setShowModelName(e.target.checked)}
                className="rounded"
              />
              <Label htmlFor="showModelName" className="font-normal cursor-pointer text-sm">
                Show 3D model name
              </Label>
            </div>
            <p className="text-xs text-gray-500 -mt-2">
              Display the model name overlay in the viewer
            </p>

            <div className="flex items-center space-x-2 pt-2">
              <input
                type="checkbox"
                id="showLogoInViewer"
                checked={showLogoInViewer}
                onChange={(e) => setShowLogoInViewer(e.target.checked)}
                className="rounded"
              />
              <Label htmlFor="showLogoInViewer" className="font-normal cursor-pointer text-sm">
                Show logo in viewer
              </Label>
            </div>
            <p className="text-xs text-gray-500 -mt-2">
              Display the logo in the viewer. Logo always appears on certificates.
            </p>

            {/* Lighting Settings */}
            <div className="border-t pt-4 mt-4">
              <h4 className="font-medium text-xs text-gray-700 mb-3">💡 Lighting</h4>
              
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="ambientLightIntensity" className="text-xs">
                    Ambient Light Intensity
                  </Label>
                  <div className="flex items-center gap-3">
                    <input
                      id="ambientLightIntensity"
                      type="range"
                      min="0"
                      max="2"
                      step="0.1"
                      value={ambientLightIntensity}
                      onChange={(e) => setAmbientLightIntensity(parseFloat(e.target.value))}
                      className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                    />
                    <span className="text-xs font-mono w-10 text-right">{ambientLightIntensity.toFixed(1)}</span>
                  </div>
                  <p className="text-xs text-gray-500">
                    Overall scene brightness (default: 0.6)
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="directionalLightIntensity" className="text-xs">
                    Directional Light Intensity
                  </Label>
                  <div className="flex items-center gap-3">
                    <input
                      id="directionalLightIntensity"
                      type="range"
                      min="0"
                      max="2"
                      step="0.1"
                      value={directionalLightIntensity}
                      onChange={(e) => setDirectionalLightIntensity(parseFloat(e.target.value))}
                      className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                    />
                    <span className="text-xs font-mono w-10 text-right">{directionalLightIntensity.toFixed(1)}</span>
                  </div>
                  <p className="text-xs text-gray-500">
                    Side lighting intensity for highlights & shadows (default: 0.8)
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* PIN Management Section */}
          <div className="space-y-3 p-4 border rounded-lg">
            <h3 className="font-semibold text-sm">PIN Security</h3>
            <p className="text-xs text-gray-500">Manage viewer access PIN code</p>
            
            {currentPin && (
              <div className="space-y-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPin(!showPin)}
                  className="w-full"
                >
                  <Eye className="h-3 w-3 mr-2" />
                  {showPin ? 'Hide PIN' : 'Show PIN'}
                </Button>
                
                {showPin && (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-md text-center">
                    <p className="text-2xl font-mono font-bold tracking-widest text-blue-900">
                      {currentPin}
                    </p>
                  </div>
                )}
              </div>
            )}
            
            {onGeneratePin && (
              <Button
                variant="outline"
                size="sm"
                onClick={onGeneratePin}
                className="w-full"
              >
                <RefreshCw className="h-3 w-3 mr-2" />
                Generate New PIN
              </Button>
            )}
            
            <div className="bg-yellow-50 border border-yellow-200 rounded-md p-2">
              <p className="text-xs text-yellow-900">
                💡 Generate a new PIN if the current one has been compromised or you want to revoke access.
              </p>
            </div>
          </div>

          {/* Default model, shown until the first drawing arrives */}
          {models.length > 0 && (
            <div className="space-y-2 p-3 bg-orange-50 border border-orange-200 rounded-md">
              <Label htmlFor="defaultModelId" className="text-xs font-medium">
                🎯 Default Model (when no textures uploaded)
              </Label>
              <select
                id="defaultModelId"
                value={defaultModelId}
                onChange={(e) => setDefaultModelId(e.target.value)}
                className="w-full h-9 px-3 text-sm border rounded-md bg-white"
              >
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-600">
                This model will be shown by default until a texture is uploaded. Once textures are uploaded, only models with textures will be displayed.
              </p>
            </div>
          )}

          {/* Classroom Viewers Section */}
          <div className="space-y-4 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm">Classroom Viewers</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Allow teachers to register classroom displays via{' '}
                  <a
                    href={`${BASE_PATH}/klase`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline font-medium"
                  >
                    /klase
                  </a>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="classroomEnabled"
                  checked={classroomEnabled}
                  onChange={(e) => setClassroomEnabled(e.target.checked)}
                  className="rounded"
                />
                <Label htmlFor="classroomEnabled" className="font-normal cursor-pointer text-sm">
                  Enabled
                </Label>
              </div>
            </div>

            {classroomEnabled && (
              <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-xs text-amber-900">
                <p><strong>How it works:</strong> Teachers visit <strong>/klase</strong>, register their school,
                and receive a unique classroom viewer link + PIN + printable worksheets with QR codes.
                Their uploads appear only on the classroom display — this museum viewer continues showing all textures.</p>
              </div>
            )}
          </div>

          {/* Display Info Section */}
          <div className="space-y-3 p-4 border rounded-lg bg-gray-50">
            <h3 className="font-semibold text-sm">Display Features</h3>
            <div className="text-xs space-y-2 text-gray-600">
              <div className="flex items-start gap-2">
                <span className="text-green-600">✓</span>
                <span>Drawing number displayed on bottom-left corner</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-green-600">✓</span>
                <span>Custom logo displayed on bottom-right corner</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-green-600">✓</span>
                <span>IndexedDB caching for offline viewing and fast load times</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-green-600">✓</span>
                <span>3D model rotation and texture application</span>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 text-sm text-red-600 bg-red-50 rounded-md border border-red-200">
              {error}
            </div>
          )}

          {success && (
            <div className="p-3 text-sm text-green-600 bg-green-50 rounded-md border border-green-200">
              Settings saved successfully!
            </div>
          )}

          <Button onClick={handleSave} className="w-full" disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

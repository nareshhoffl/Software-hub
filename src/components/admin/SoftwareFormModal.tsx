import { useState } from 'react';
import {
  CheckCircle2,
  Link2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Category, SoftwareItem } from '../../types.ts';
import { api } from '../../lib/api.ts';
import { slugify } from '../../utils/catalog.ts';

interface SoftwareFormModalProps {
  token: string;
  categories: Category[];
  editing: SoftwareItem | null;
  onClose: () => void;
  onSaved: (item: SoftwareItem) => void;
}

const OS_CHOICES = ['Windows', 'Android', 'macOS', 'Linux'];

export function SoftwareFormModal({
  token,
  categories,
  editing,
  onClose,
  onSaved,
}: SoftwareFormModalProps) {
  const [name, setName] = useState(editing?.name ?? '');
  const [slug, setSlug] = useState(editing?.slug ?? '');
  const [developer, setDeveloper] = useState(editing?.developer ?? '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? categories[0]?.id ?? '');
  const [version, setVersion] = useState(editing?.version ?? '1.0.0');
  const [fileSize, setFileSize] = useState(editing?.fileSize ?? '');
  const [osList, setOsList] = useState<string[]>(editing?.osList ?? ['Windows']);
  const [summary, setSummary] = useState(editing?.summary ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [featuresText, setFeaturesText] = useState((editing?.features ?? []).join('\n'));
  const [reqOs, setReqOs] = useState(editing?.requirements.os ?? 'Windows 10/11 (64-bit)');
  const [reqProcessor, setReqProcessor] = useState(editing?.requirements.processor ?? 'Dual-core 1.8 GHz CPU');
  const [reqMemory, setReqMemory] = useState(editing?.requirements.memory ?? '4 GB RAM');
  const [reqStorage, setReqStorage] = useState(editing?.requirements.storage ?? '500 MB available space');
  const [reqGraphics, setReqGraphics] = useState(editing?.requirements.graphics ?? '');
  const [logoUrl, setLogoUrl] = useState(editing?.logoUrl ?? '');
  const [screenshots, setScreenshots] = useState<string[]>(editing?.screenshots ?? []);
  const [newShotUrl, setNewShotUrl] = useState('');
  const [externalDownloadUrl, setExternalDownloadUrl] = useState(editing?.externalDownloadUrl ?? '');
  const [uploadedFileName, setUploadedFileName] = useState(editing?.uploadedFileName ?? '');
  const [uploadedOriginalName, setUploadedOriginalName] = useState(editing?.uploadedOriginalName ?? '');
  const [uploadedFileSizeBytes, setUploadedFileSizeBytes] = useState<number | undefined>(
    editing?.uploadedFileSizeBytes,
  );
  const [officialWebsite, setOfficialWebsite] = useState(editing?.officialWebsite ?? '');
  const [published, setPublished] = useState(editing?.published ?? true);
  const [featured, setFeatured] = useState(editing?.featured ?? false);

  const [uploading, setUploading] = useState<'logo' | 'shot' | 'installer' | null>(null);
  const [linkCheckMsg, setLinkCheckMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleOs = (os: string) => {
    setOsList((prev) =>
      prev.includes(os) ? (prev.length > 1 ? prev.filter((x) => x !== os) : prev) : [...prev, os],
    );
  };

  const handleUploadLogo = async (file: File) => {
    setUploading('logo');
    setError(null);
    try {
      const res = await api.uploadImage(token, file);
      setLogoUrl(res.url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploading(null);
    }
  };

  const handleUploadScreenshot = async (file: File) => {
    setUploading('shot');
    setError(null);
    try {
      const res = await api.uploadImage(token, file);
      setScreenshots((prev) => [...prev, res.url]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Screenshot upload failed.');
    } finally {
      setUploading(null);
    }
  };

  const handleUploadInstaller = async (file: File) => {
    setUploading('installer');
    setError(null);
    try {
      const res = await api.uploadInstaller(token, file);
      setUploadedFileName(res.uploadedFileName);
      setUploadedOriginalName(res.uploadedOriginalName);
      setUploadedFileSizeBytes(res.uploadedFileSizeBytes);
      if (!fileSize.trim()) setFileSize(res.formattedSize);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Installer upload failed.');
    } finally {
      setUploading(null);
    }
  };

  const handleCheckLink = async () => {
    if (!externalDownloadUrl.trim()) return;
    setLinkCheckMsg('Checking...');
    try {
      const res = await api.checkLink(token, externalDownloadUrl.trim());
      setLinkCheckMsg(`${res.status.toUpperCase()}: ${res.message}`);
    } catch (err: unknown) {
      setLinkCheckMsg(err instanceof Error ? err.message : 'Check failed.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        slug: slugify(slug || name),
        developer: developer.trim(),
        categoryId,
        version: version.trim(),
        fileSize: fileSize.trim(),
        osList,
        summary: summary.trim(),
        description: description.trim(),
        features: featuresText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        requirements: {
          os: reqOs.trim(),
          processor: reqProcessor.trim(),
          memory: reqMemory.trim(),
          storage: reqStorage.trim(),
          graphics: reqGraphics.trim(),
        },
        logoUrl: logoUrl.trim(),
        screenshots,
        externalDownloadUrl: externalDownloadUrl.trim(),
        uploadedFileName,
        uploadedOriginalName,
        uploadedFileSizeBytes,
        officialWebsite: officialWebsite.trim(),
        published,
        featured,
      };
      const result = editing
        ? await api.updateSoftware(token, editing.id, payload)
        : await api.createSoftware(token, payload);
      onSaved(result.software);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save software listing.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="software-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-800 bg-[#0B0F17] overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 id="software-modal-title" className="font-display text-xl font-bold text-white">
            {editing ? `Edit ${editing.name}` : 'Add New Software'}
          </h2>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-6">
          {error && (
            <div role="alert" className="rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-2.5 text-sm text-red-200">
              {error}
            </div>
          )}

          {/* Core Identity */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sw-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Software Name *
              </label>
              <input
                id="sw-name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editing) setSlug(slugify(e.target.value));
                }}
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sw-developer" className="block text-xs font-medium text-slate-300 mb-1.5">
                Publisher / Developer *
              </label>
              <input
                id="sw-developer"
                type="text"
                required
                value={developer}
                onChange={(e) => setDeveloper(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sw-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                Category *
              </label>
              <select
                id="sw-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sw-version" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Version *
                </label>
                <input
                  id="sw-version"
                  type="text"
                  required
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm font-mono text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="sw-size" className="block text-xs font-medium text-slate-300 mb-1.5">
                  File Size *
                </label>
                <input
                  id="sw-size"
                  type="text"
                  required
                  placeholder="e.g. 42.5 MB"
                  value={fileSize}
                  onChange={(e) => setFileSize(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm font-mono text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Operating Systems */}
          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">
              Operating System Compatibility *
            </span>
            <div className="flex flex-wrap gap-2">
              {OS_CHOICES.map((os) => {
                const active = osList.includes(os);
                return (
                  <button
                    key={os}
                    type="button"
                    onClick={() => toggleOs(os)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-700 bg-[#05070B] text-slate-300 hover:text-white'
                    }`}
                  >
                    {os}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Copy */}
          <div className="space-y-4">
            <div>
              <label htmlFor="sw-summary" className="block text-xs font-medium text-slate-300 mb-1.5">
                Short Summary *
              </label>
              <input
                id="sw-summary"
                type="text"
                required
                minLength={5}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="sw-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
                Full Description *
              </label>
              <textarea
                id="sw-desc"
                rows={4}
                required
                minLength={10}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none resize-y"
              />
            </div>

            <div>
              <label htmlFor="sw-features" className="block text-xs font-medium text-slate-300 mb-1.5">
                Key Features (one per line)
              </label>
              <textarea
                id="sw-features"
                rows={4}
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
                placeholder="Fast installation&#10;Low memory usage"
                className="w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none resize-y"
              />
            </div>
          </div>

          {/* Requirements */}
          <div className="space-y-3 border-t border-slate-800 pt-5">
            <h3 className="text-sm font-semibold text-white">System Requirements</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                aria-label="Required OS"
                placeholder="OS requirement"
                value={reqOs}
                onChange={(e) => setReqOs(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
              <input
                type="text"
                aria-label="Required Processor"
                placeholder="Processor"
                value={reqProcessor}
                onChange={(e) => setReqProcessor(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
              <input
                type="text"
                aria-label="Required Memory"
                placeholder="Memory / RAM"
                value={reqMemory}
                onChange={(e) => setReqMemory(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
              <input
                type="text"
                aria-label="Required Storage"
                placeholder="Storage"
                value={reqStorage}
                onChange={(e) => setReqStorage(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
              <input
                type="text"
                aria-label="Required Graphics"
                placeholder="Graphics (optional)"
                value={reqGraphics}
                onChange={(e) => setReqGraphics(e.target.value)}
                className="h-10 sm:col-span-2 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Uploads & Download Links */}
          <div className="space-y-4 border-t border-slate-800 pt-5">
            <h3 className="text-sm font-semibold text-white">Downloads, Logo &amp; Screenshots</h3>

            {/* Official website */}
            <div>
              <label htmlFor="sw-website" className="block text-xs font-medium text-slate-300 mb-1.5">
                Official Website URL
              </label>
              <input
                id="sw-website"
                type="url"
                placeholder="https://example.com"
                value={officialWebsite}
                onChange={(e) => setOfficialWebsite(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            {/* External Download Link */}
            <div>
              <label htmlFor="sw-download" className="block text-xs font-medium text-slate-300 mb-1.5">
                External Download Link
              </label>
              <div className="flex gap-2">
                <input
                  id="sw-download"
                  type="url"
                  placeholder="https://example.com/download"
                  value={externalDownloadUrl}
                  onChange={(e) => setExternalDownloadUrl(e.target.value)}
                  className="h-10 flex-1 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCheckLink}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Check Link</span>
                </button>
              </div>
              {linkCheckMsg && (
                <p className="mt-1.5 text-xs text-blue-300">{linkCheckMsg}</p>
              )}
            </div>

            {/* Upload Installer */}
            <div className="rounded-lg border border-slate-800 bg-[#05070B] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-white">Upload Installation File (optional)</p>
                  <p className="text-xs text-slate-400">
                    Supports .exe, .msi, .apk, .dmg, .zip, .deb, .tar, .gz, .pdf (up to 100 MB)
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3 py-2 text-xs font-medium text-white hover:border-blue-500 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploading === 'installer' ? 'Uploading...' : 'Choose File'}</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".zip,.exe,.msi,.apk,.dmg,.pkg,.tar,.gz,.deb,.rpm,.appimage,.7z,.iso,.pdf,.txt"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUploadInstaller(file);
                    }}
                  />
                </label>
              </div>
              {uploadedFileName && (
                <div className="flex items-center justify-between gap-2 pt-2 text-xs text-blue-300 border-t border-slate-800">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    Hosted file: {uploadedOriginalName || uploadedFileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedFileName('');
                      setUploadedOriginalName('');
                      setUploadedFileSizeBytes(undefined);
                    }}
                    className="text-red-400 hover:text-red-300 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Logo Upload */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="sw-logo-url" className="block text-xs font-medium text-slate-300">
                  Logo Image URL or Upload
                </label>
                <div className="flex gap-2">
                  <input
                    id="sw-logo-url"
                    type="text"
                    placeholder="/api/uploads/..."
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    className="h-10 flex-1 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                  <label className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-700 bg-[#111827] px-3 text-xs text-white hover:border-blue-500 cursor-pointer whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploading === 'logo' ? '...' : 'Upload'}</span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".png,.jpg,.jpeg,.webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadLogo(file);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-300">
                  Add Screenshot
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Image URL"
                    value={newShotUrl}
                    onChange={(e) => setNewShotUrl(e.target.value)}
                    className="h-10 flex-1 rounded-lg border border-slate-700 bg-[#05070B] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newShotUrl.trim()) return;
                      setScreenshots((prev) => [...prev, newShotUrl.trim()]);
                      setNewShotUrl('');
                    }}
                    className="inline-flex h-10 items-center rounded-lg border border-slate-700 bg-[#111827] px-2.5 text-white hover:border-blue-500 cursor-pointer"
                    aria-label="Add screenshot URL"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <label className="inline-flex h-10 items-center gap-1 rounded-lg border border-slate-700 bg-[#111827] px-3 text-xs text-white hover:border-blue-500 cursor-pointer whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploading === 'shot' ? '...' : 'Upload'}</span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".png,.jpg,.jpeg,.webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadScreenshot(file);
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {screenshots.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {screenshots.map((shot, idx) => (
                  <div
                    key={`${shot}-${idx}`}
                    className="relative h-16 w-24 overflow-hidden rounded-lg border border-slate-700 bg-[#05070B]"
                  >
                    <img
                      src={shot}
                      alt={`Screenshot ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove screenshot ${idx + 1}`}
                      onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute right-1 top-1 rounded bg-black/75 p-0.5 text-white hover:bg-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Publish & Featured Flags */}
          <div className="flex flex-wrap items-center gap-6 border-t border-slate-800 pt-5">
            <label className="inline-flex items-center gap-2 text-sm text-white cursor-pointer">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              <span>Published on public website</span>
            </label>

            <label className="inline-flex items-center gap-2 text-sm text-white cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              <span>Show in Homepage Featured section</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-slate-700 px-4 text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading !== null}
              className="h-10 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Listing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

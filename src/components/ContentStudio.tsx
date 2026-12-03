import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eraser,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../api.ts';
import type { BusinessSettings, ContentDraft, Product } from '../types.ts';

interface ContentStudioProps {
  products: Product[];
  settings: BusinessSettings;
  preselectedProductId: number | null;
  onDraftSaved: () => Promise<void>;
  onSendToCalendar: (payload: {
    title: string;
    platform: 'Instagram' | 'WhatsApp' | 'Facebook Marketplace';
    caption: string;
    product_id: number | null;
  }) => void;
}

const BACKDROP_PRESETS = [
  { id: 'original', label: 'Original', color: null },
  { id: 'obsidian', label: 'Obsidian Matte', color: '#09090b' },
  { id: 'charcoal', label: 'Brushed Slate', color: '#27272a' },
  { id: 'travertine', label: 'Warm Stone', color: '#e7e2da' },
  { id: 'white', label: 'Studio White', color: '#ffffff' },
  { id: 'transparent', label: 'Transparent PNG', color: 'transparent' },
];

export const ContentStudio: React.FC<ContentStudioProps> = ({
  products,
  settings,
  preselectedProductId,
  onDraftSaved,
  onSendToCalendar,
}) => {
  const [selectedProductId, setSelectedProductId] = useState<string>(
    preselectedProductId ? String(preselectedProductId) : products[0] ? String(products[0].id) : ''
  );
  const [customTopic, setCustomTopic] = useState('');
  const [platform, setPlatform] = useState<'Instagram' | 'WhatsApp' | 'Facebook Marketplace'>('Instagram');
  const [tone, setTone] = useState('Premium Minimalist');

  // Image Studio State
  const [sourceImageUrl, setSourceImageUrl] = useState<string>(
    products[0]?.image_url || '/src/assets/images/cuban_chain_silver_1796311365233.jpg'
  );
  const [removeBg, setRemoveBg] = useState(false);
  const [bgTolerance, setBgTolerance] = useState(38);
  const [bgPreset, setBgPreset] = useState('obsidian');
  const [brightness, setBrightness] = useState(104);
  const [contrast, setContrast] = useState(108);
  const [paddingScale, setPaddingScale] = useState(92);
  const [editedDataUrl, setEditedDataUrl] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Copy State
  const [activeLangTab, setActiveLangTab] = useState<'english' | 'local'>('english');
  const [englishCopy, setEnglishCopy] = useState({ caption: '', description: '', hashtags: '' });
  const [localCopy, setLocalCopy] = useState({ caption: '', description: '', hashtags: '' });
  const [generating, setGenerating] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedFlag, setCopiedFlag] = useState(false);

  // Saved Drafts
  const [drafts, setDrafts] = useState<ContentDraft[]>([]);
  const [savingDraft, setSavingDraft] = useState(false);

  const selectedProduct = products.find((p) => String(p.id) === selectedProductId) ?? null;

  const loadDrafts = async () => {
    try {
      const res = await apiRequest<{ drafts: ContentDraft[] }>('/api/content-drafts');
      setDrafts(res.drafts);
    } catch {
      // ignore initial load error
    }
  };

  useEffect(() => {
    loadDrafts();
  }, []);

  useEffect(() => {
    if (preselectedProductId) {
      setSelectedProductId(String(preselectedProductId));
      const found = products.find((p) => p.id === preselectedProductId);
      if (found) setSourceImageUrl(found.image_url);
    }
  }, [preselectedProductId, products]);

  // Render Studio Canvas whenever photo or adjustments change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImageUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 720;
      canvas.width = size;
      canvas.height = size;
      ctx.clearRect(0, 0, size, size);

      const presetObj = BACKDROP_PRESETS.find((b) => b.id === bgPreset);
      if (presetObj && presetObj.color && presetObj.color !== 'transparent') {
        ctx.fillStyle = presetObj.color;
        ctx.fillRect(0, 0, size, size);
      }

      // Draw image onto an offscreen canvas for pixel processing
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d');
      if (!octx) return;

      const scale = paddingScale / 100;
      const drawSize = size * scale;
      const offset = (size - drawSize) / 2;

      octx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      const imgAspect = img.width / img.height;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (imgAspect > 1) {
        sw = img.height;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width;
        sy = (img.height - sh) / 2;
      }
      octx.drawImage(img, sx, sy, sw, sh, offset, offset, drawSize, drawSize);
      octx.filter = 'none';

      if (removeBg || bgPreset !== 'original') {
        const frame = octx.getImageData(0, 0, size, size);
        const data = frame.data;

        if (removeBg) {
          // Sample 4 corners inside drawn image bounds to detect studio background color
          const sampleX = Math.min(size - 2, Math.max(1, Math.round(offset + 4)));
          const sampleY = Math.min(size - 2, Math.max(1, Math.round(offset + 4)));
          const idx0 = (sampleY * size + sampleX) * 4;
          const bgR = data[idx0];
          const bgG = data[idx0 + 1];
          const bgB = data[idx0 + 2];

          const tol = bgTolerance * 1.6;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] === 0) continue;
            const dr = data[i] - bgR;
            const dg = data[i + 1] - bgG;
            const db = data[i + 2] - bgB;
            const dist = Math.sqrt(dr * dr + dg * dg + db * db);
            if (dist < tol * 0.72) {
              data[i + 3] = 0;
            } else if (dist < tol) {
              const alphaRatio = (dist - tol * 0.72) / (tol * 0.28);
              data[i + 3] = Math.round(data[i + 3] * alphaRatio);
            }
          }
          octx.putImageData(frame, 0, 0);
        }
      }

      if (bgPreset === 'original' && !removeBg) {
        ctx.drawImage(off, 0, 0);
      } else {
        if (removeBg) {
          ctx.shadowColor = 'rgba(0,0,0,0.35)';
          ctx.shadowBlur = 24;
          ctx.shadowOffsetY = 12;
        }
        ctx.drawImage(off, 0, 0);
        ctx.shadowColor = 'transparent';
      }

      try {
        setEditedDataUrl(canvas.toDataURL('image/png'));
      } catch {
        setEditedDataUrl(sourceImageUrl);
      }
    };
    img.src = sourceImageUrl;
  }, [sourceImageUrl, removeBg, bgTolerance, bgPreset, brightness, contrast, paddingScale]);

  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Please upload an image under 5 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleProductChange = (val: string) => {
    setSelectedProductId(val);
    const prod = products.find((p) => String(p.id) === val);
    if (prod) {
      setSourceImageUrl(prod.image_url);
    }
  };

  const handleGenerateCopy = async () => {
    setError(null);
    setAiNotice(null);

    if (!selectedProduct && customTopic.trim().length < 3) {
      setError('Select a product or enter a custom topic (min 3 characters).');
      return;
    }

    setGenerating(true);
    try {
      const res = await apiRequest<{
        mode: 'live-ai' | 'demo';
        notice?: string;
        english: { caption: string; description: string; hashtags: string };
        localLanguage: { languageName: string; caption: string; description: string; hashtags: string };
      }>('/api/ai/content', {
        method: 'POST',
        body: JSON.stringify({
          productId: selectedProduct ? selectedProduct.id : null,
          customTopic: customTopic.trim(),
          platform,
          tone,
          imageDataUrl: editedDataUrl.startsWith('data:image/') ? editedDataUrl : null,
        }),
      });

      setEnglishCopy(res.english);
      setLocalCopy({
        caption: res.localLanguage.caption,
        description: res.localLanguage.description,
        hashtags: res.localLanguage.hashtags,
      });
      if (res.notice) setAiNotice(res.notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI copy.');
    } finally {
      setGenerating(false);
    }
  };

  const currentCopy = activeLangTab === 'english' ? englishCopy : localCopy;
  const updateCurrentCopy = (field: 'caption' | 'description' | 'hashtags', value: string) => {
    if (activeLangTab === 'english') {
      setEnglishCopy((prev) => ({ ...prev, [field]: value }));
    } else {
      setLocalCopy((prev) => ({ ...prev, [field]: value }));
    }
  };

  const handleSaveDraft = async (status: 'Pending Approval' | 'Approved') => {
    if (currentCopy.caption.trim().length < 3) {
      setError('Generate or write a caption before saving.');
      return;
    }
    setError(null);
    setSavingDraft(true);
    try {
      await apiRequest('/api/content-drafts', {
        method: 'POST',
        body: JSON.stringify({
          product_id: selectedProduct?.id ?? null,
          platform,
          language: activeLangTab === 'english' ? 'English' : settings.local_language,
          caption: currentCopy.caption,
          description: currentCopy.description,
          hashtags: currentCopy.hashtags,
          image_data_url: editedDataUrl || sourceImageUrl,
          bg_preset: BACKDROP_PRESETS.find((b) => b.id === bgPreset)?.label ?? 'Original',
          status,
        }),
      });
      await loadDrafts();
      await onDraftSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save draft.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleUpdateDraftStatus = async (id: number, status: 'Approved' | 'Pending Approval') => {
    await apiRequest(`/api/content-drafts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadDrafts();
    await onDraftSaved();
  };

  const handleDeleteDraft = async (id: number) => {
    await apiRequest(`/api/content-drafts/${id}`, { method: 'DELETE' });
    await loadDrafts();
    await onDraftSaved();
  };

  const handleCopyPack = async () => {
    const text = `${currentCopy.caption}\n\n${currentCopy.description}\n\n${currentCopy.hashtags}`.trim();
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedFlag(true);
    setTimeout(() => setCopiedFlag(false), 1800);
  };

  const handleDownloadPng = () => {
    if (!editedDataUrl) return;
    const link = document.createElement('a');
    link.href = editedDataUrl;
    link.download = `${(selectedProduct?.name || 'accessory').toLowerCase().replace(/\s+/g, '-')}-studio.png`;
    link.click();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          AI Content Studio
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Clean product photo editing, background removal, bilingual AI captions, and owner approval before posting
        </p>
      </div>

      {error && (
        <div className="p-3.5 text-xs text-rose-300 bg-rose-950/50 border border-rose-800 rounded-lg">
          {error}
        </div>
      )}

      {aiNotice && (
        <div className="p-3.5 text-xs text-zinc-300 bg-zinc-900 border border-zinc-700 rounded-lg">
          {aiNotice}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Photo Studio + Background Removal */}
        <section className="xl:col-span-5 bg-[#111114] border border-zinc-800 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-white">
              1. Photo Editor & Backdrop
            </h2>
            <label className="px-3 py-1.5 text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg hover:bg-zinc-800 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Photo</span>
              <input type="file" accept="image/*" onChange={handleUploadPhoto} className="hidden" />
            </label>
          </div>

          {/* Canvas Preview with checkerboard behind transparent mode */}
          <div
            className="aspect-square w-full rounded-lg overflow-hidden border border-zinc-800 relative flex items-center justify-center"
            style={{
              backgroundImage:
                'linear-gradient(45deg, #18181b 25%, transparent 25%), linear-gradient(-45deg, #18181b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #18181b 75%), linear-gradient(-45deg, transparent 75%, #18181b 75%)',
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
            }}
          >
            <canvas ref={canvasRef} className="w-full h-full object-contain" />
          </div>

          {/* Background Removal & Studio Controls */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setRemoveBg((v) => !v)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                  removeBg
                    ? 'bg-white text-zinc-950 border-white'
                    : 'bg-zinc-900 text-zinc-200 border-zinc-700 hover:bg-zinc-800'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{removeBg ? 'Background Removed' : 'Remove Background'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                className="px-3.5 py-2 text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>
            </div>

            {removeBg && (
              <div>
                <div className="flex justify-between text-xs text-zinc-400 mb-1">
                  <span>Edge Sensitivity</span>
                  <span className="font-mono tabular-nums">{bgTolerance}</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={95}
                  value={bgTolerance}
                  onChange={(e) => setBgTolerance(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>
            )}

            <div>
              <div className="text-xs font-medium text-zinc-300 mb-2">Studio Backdrop</div>
              <div className="grid grid-cols-3 gap-2">
                {BACKDROP_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setBgPreset(preset.id);
                      if (preset.id !== 'original' && !removeBg) {
                        setRemoveBg(true);
                      }
                    }}
                    className={`px-2.5 py-1.5 text-xs rounded-lg border text-left truncate transition-colors ${
                      bgPreset === preset.id
                        ? 'border-white bg-zinc-800 text-white'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                  <span>Light</span>
                  <span className="font-mono">{brightness}%</span>
                </div>
                <input
                  type="range"
                  min={75}
                  max={135}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                  <span>Contrast</span>
                  <span className="font-mono">{contrast}%</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={140}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                  <span>Scale</span>
                  <span className="font-mono">{paddingScale}%</span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={100}
                  value={paddingScale}
                  onChange={(e) => setPaddingScale(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Right: AI Generator + Bilingual Editor + Live Preview */}
        <section className="xl:col-span-7 bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              2. AI Copy & Platform Preview
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Catalog Product
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                >
                  <option value="">Custom Topic (Not linked)</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({settings.currency_symbol}
                      {p.price})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Tone</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                >
                  <option value="Premium Minimalist">Premium Minimalist</option>
                  <option value="Streetwear Bold">Streetwear Bold</option>
                  <option value="Wedding & Festive">Wedding & Festive</option>
                  <option value="Trust & Durability">Trust & Durability</option>
                </select>
              </div>
            </div>

            {!selectedProduct && (
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Custom Topic / Drop Title
                </label>
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="e.g., Festive Layering Combo — Chain + Leather Cuff"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
                {(['Instagram', 'WhatsApp', 'Facebook Marketplace'] as const).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setPlatform(plat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      platform === plat
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={generating}
                onClick={handleGenerateCopy}
                className="px-4 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{generating ? 'Generating...' : 'Generate EN + ' + settings.local_language}</span>
              </button>
            </div>
          </div>

          {/* Language Switcher + Editable Fields */}
          <div className="space-y-4 pt-2 border-t border-zinc-800">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setActiveLangTab('english')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeLangTab === 'english'
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLangTab('local')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeLangTab === 'local'
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {settings.local_language}
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyPack}
                className="px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white border border-zinc-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {copiedFlag ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedFlag ? 'Copied' : 'Copy Copy Pack'}</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Caption / Hook</label>
              <textarea
                rows={3}
                value={currentCopy.caption}
                onChange={(e) => updateCurrentCopy('caption', e.target.value)}
                placeholder="Click Generate above or write your own caption..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                Product Description & CTA
              </label>
              <textarea
                rows={2}
                value={currentCopy.description}
                onChange={(e) => updateCurrentCopy('description', e.target.value)}
                placeholder="Material, price, and delivery callout..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Hashtags</label>
              <input
                type="text"
                value={currentCopy.hashtags}
                onChange={(e) => updateCurrentCopy('hashtags', e.target.value)}
                placeholder="#MensChains #MensAccessories..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs font-mono text-zinc-200 focus:outline-none focus:border-zinc-500"
              />
            </div>
          </div>

          {/* Live Platform Mockup Preview */}
          <div className="pt-4 border-t border-zinc-800 space-y-3">
            <div className="text-xs font-medium text-zinc-400">
              {platform} Preview ({activeLangTab === 'english' ? 'English' : settings.local_language})
            </div>
            <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-4 flex flex-col sm:flex-row gap-4 items-start">
              <div className="w-24 h-24 rounded-md overflow-hidden border border-zinc-800 shrink-0 bg-zinc-900">
                {editedDataUrl && (
                  <img src={editedDataUrl} alt="Studio preview" className="w-full h-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="text-xs font-semibold text-white">
                  {platform === 'Instagram'
                    ? settings.instagram_handle
                    : platform === 'WhatsApp'
                      ? `${settings.business_name} · WhatsApp Broadcast`
                      : `${selectedProduct?.name || customTopic || 'Men\'s Accessory'} · ${
                          selectedProduct
                            ? `${settings.currency_symbol}${selectedProduct.price.toLocaleString()}`
                            : 'Marketplace'
                        }`}
                </div>
                <p className="text-xs text-zinc-200 whitespace-pre-line">
                  {currentCopy.caption || 'Your generated caption preview will appear here.'}
                </p>
                {currentCopy.description && (
                  <p className="text-xs text-zinc-400">{currentCopy.description}</p>
                )}
                {currentCopy.hashtags && (
                  <p className="text-[11px] font-mono text-zinc-500 break-words">{currentCopy.hashtags}</p>
                )}
              </div>
            </div>
          </div>

          {/* Owner Approval Actions */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingDraft}
                onClick={() => handleSaveDraft('Pending Approval')}
                className="px-3.5 py-2 text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Save Pending Draft
              </button>
              <button
                type="button"
                disabled={savingDraft}
                onClick={() => handleSaveDraft('Approved')}
                className="px-4 py-2 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approve for Posting</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                onSendToCalendar({
                  title: selectedProduct ? `Feature: ${selectedProduct.name}` : customTopic || 'New Product Post',
                  platform,
                  caption: `${currentCopy.caption}\n${currentCopy.hashtags}`.trim(),
                  product_id: selectedProduct?.id ?? null,
                })
              }
              className="text-xs text-zinc-300 underline underline-offset-4 hover:text-white whitespace-nowrap shrink-0"
            >
              Schedule in Calendar
            </button>
          </div>
        </section>
      </div>

      {/* Saved Drafts Queue */}
      <section className="bg-[#111114] border border-zinc-800 rounded-xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Saved Content Drafts & Owner Approvals
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Review, approve, and copy ready-to-publish assets manually to your social apps
            </p>
          </div>
          <span className="font-mono text-xs text-zinc-400 tabular-nums">
            {drafts.length} saved
          </span>
        </div>

        {drafts.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
            No content drafts saved yet. Generate copy above and save a draft.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800">
            {drafts.map((draft) => (
              <div key={draft.id} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  {draft.image_data_url && (
                    <img
                      src={draft.image_data_url}
                      alt={draft.platform}
                      className="w-12 h-12 rounded-md object-cover border border-zinc-800 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      <span className="text-zinc-200 font-medium">{draft.platform}</span>
                      <span aria-hidden="true">·</span>
                      <span>{draft.language}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          draft.status === 'Approved' ? 'text-emerald-400 font-medium' : 'text-amber-400'
                        }
                      >
                        {draft.status}
                      </span>
                    </div>
                    <p className="text-sm text-zinc-200 mt-1 line-clamp-2">{draft.caption}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {draft.status !== 'Approved' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateDraftStatus(draft.id, 'Approved')}
                      className="px-3 py-1.5 text-xs font-medium bg-white text-zinc-950 rounded-lg hover:bg-zinc-200 whitespace-nowrap"
                    >
                      Approve
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`${draft.caption}\n\n${draft.description}\n\n${draft.hashtags}`);
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-200 rounded-lg hover:bg-zinc-800 whitespace-nowrap"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDraft(draft.id)}
                    className="p-1.5 text-zinc-400 hover:text-rose-400 rounded-lg"
                    aria-label="Delete draft"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

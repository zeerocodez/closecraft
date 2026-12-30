'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ImagePlus, Loader2, PackagePlus, Trash2 } from 'lucide-react';
import { validateWhatsAppMedia, WHATSAPP_MEDIA_ACCEPT } from '@/lib/whatsapp/media';

interface CatalogueItem {
  id: string;
  name: string;
  description: string;
  price: number | null;
  currency: string;
  mediaType: string | null;
  mediaId: string | null;
  mediaUrl: string | null;
  mediaFileName: string | null;
  active: boolean;
}

/**
 * Settings → Catalogue: the clear setup location for tenant products.
 * Add name + price + photo/video once; send from any Inbox conversation
 * with two taps. WhatsApp limits are stated before upload, and every
 * error says how to fix it.
 */
export function CatalogueSettingsCard() {
  const [items, setItems] = useState<CatalogueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [pendingMedia, setPendingMedia] = useState<{
    mediaId: string;
    mediaType: string;
    mediaFileName: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/catalogue');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || 'Could not load your catalogue.');
      else {
        setItems(data.items || []);
        setError(null);
      }
    } catch {
      setError('Could not load your catalogue. Check your connection and refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    const validation = validateWhatsAppMedia({ fileName: file.name, mimeType: file.type, sizeBytes: file.size });
    if (!validation.ok) {
      setError(validation.error || 'That file cannot be sent on WhatsApp.');
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/inbox/media', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setPendingMedia({ mediaId: data.mediaId, mediaType: data.mediaType, mediaFileName: data.mediaFileName });
      setNotice(`Photo/video ready: ${file.name}. Now save the item below.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!name.trim()) {
      setError('Give the item a name customers will recognise.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/catalogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          price: price.trim() === '' ? null : Number(price.replace(/,/g, '')),
          currency: 'NGN',
          mediaType: pendingMedia?.mediaType || (mediaUrl.trim() ? 'image' : null),
          mediaId: pendingMedia?.mediaId || null,
          mediaUrl: mediaUrl.trim() || null,
          mediaFileName: pendingMedia?.mediaFileName || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save the item.');
      setName('');
      setPrice('');
      setDescription('');
      setMediaUrl('');
      setPendingMedia(null);
      setNotice('Saved. Send it from any Inbox conversation: Catalogue → tap the item.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the item.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/catalogue?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error || 'Could not remove the item.');
    else await load();
  };

  const inputClass =
    'w-full rounded-xl border border-white/10 bg-[#161a1d] px-3.5 py-3 text-base text-white placeholder-gray-500 focus:border-emerald-500/60 focus:outline-none';

  return (
    <div className="space-y-5">
      <ol className="grid gap-2 text-sm text-gray-300 sm:grid-cols-3">
        <li className="rounded-xl bg-white/[0.03] p-3"><strong className="text-white">1. Add item</strong><br />Name + price below.</li>
        <li className="rounded-xl bg-white/[0.03] p-3"><strong className="text-white">2. Add photo/video</strong><br />Image max 5 MB, video max 16 MB.</li>
        <li className="rounded-xl bg-white/[0.03] p-3"><strong className="text-white">3. Send from Inbox</strong><br />Catalogue → tap item. Price goes with it.</li>
      </ol>

      {error && (
        <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>
      )}
      {notice && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p>
      )}

      <form onSubmit={handleAdd} className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="catalogue-name" className="mb-1 block text-xs font-bold text-gray-300">Item name *</label>
            <input id="catalogue-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dental implant consultation" className={inputClass} />
          </div>
          <div>
            <label htmlFor="catalogue-price" className="mb-1 block text-xs font-bold text-gray-300">Price (₦, optional)</label>
            <input id="catalogue-price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 150000" className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="catalogue-desc" className="mb-1 block text-xs font-bold text-gray-300">Short description (optional)</label>
          <input id="catalogue-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What the customer gets, in one line" className={inputClass} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 px-4 py-3 text-sm font-bold text-white hover:bg-white/5">
            {uploading ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}
            {uploading ? 'Uploading…' : pendingMedia ? `Ready: ${pendingMedia.mediaFileName}` : 'Upload photo or video'}
            <input
              type="file"
              accept={WHATSAPP_MEDIA_ACCEPT}
              className="sr-only"
              onChange={(e) => void handleFile(e.target.files?.[0] || null)}
            />
          </label>
          <div>
            <label htmlFor="catalogue-media-url" className="sr-only">Or paste a public image/video link</label>
            <input id="catalogue-media-url" value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} placeholder="…or paste https:// image link" className={inputClass} />
          </div>
        </div>
        <p className="text-[11px] leading-relaxed text-gray-500">
          WhatsApp limits: image JPEG/PNG max 5 MB · video MP4 max 16 MB · PDF max 100 MB · caption max 1,024 characters.
          Uploaded media lasts about 30 days on WhatsApp; a public https link lasts as long as the link works.
        </p>
        <button
          type="submit"
          disabled={saving || uploading}
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40 sm:w-auto"
        >
          <PackagePlus size={16} /> {saving ? 'Saving…' : 'Save catalogue item'}
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-gray-400">Loading your catalogue…</p>
      ) : items.length === 0 ? (
        <p className="rounded-xl bg-white/[0.03] p-4 text-sm text-gray-300">
          No items yet. Add your first product or service above — then send it from the Inbox in two taps.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              {item.mediaUrl && item.mediaType === 'image' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.mediaUrl} alt="" className="h-14 w-14 rounded-xl object-cover" />
              ) : (
                <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/5 text-[10px] font-bold uppercase text-gray-400">
                  {item.mediaType || 'Text'}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white">{item.name}</p>
                <p className="text-sm text-emerald-300">
                  {item.price != null ? `${item.currency} ${Number(item.price).toLocaleString('en-NG')}` : 'Price on request'}
                  {item.mediaFileName ? <span className="text-gray-500"> · {item.mediaFileName}</span> : null}
                </p>
                {item.description && <p className="truncate text-xs text-gray-400">{item.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => void handleDelete(item.id)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/10"
                aria-label={`Remove ${item.name} from catalogue`}
              >
                <Trash2 size={14} /> Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

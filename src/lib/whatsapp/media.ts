/**
 * WhatsApp media rules (Meta Cloud API) in plain language.
 *
 * Limits checked against Meta's media reference, Dec 2026:
 *  - Image: JPEG/PNG/static WebP, max 5 MB, 8-bit RGB/RGBA
 *  - Video: MP4/3GPP (H.264 + AAC), max 16 MB
 *  - Document: PDF/Office/TXT, max 100 MB
 *  - Caption (image/video/document): max 1,024 characters
 * Free-form media, like text, only sends inside the 24-hour window.
 * Pure module: the Inbox UI, upload API and tests share one definition,
 * and every rejection tells the client exactly how to fix it.
 */

export type WhatsAppMediaKind = 'image' | 'video' | 'document';

export interface MediaRule {
  kind: WhatsAppMediaKind;
  label: string;
  maxBytes: number;
  mimeTypes: string[];
  fixHint: string;
}

export const WHATSAPP_MEDIA_RULES: Record<WhatsAppMediaKind, MediaRule> = {
  image: {
    kind: 'image',
    label: 'Image',
    maxBytes: 5 * 1024 * 1024,
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    fixHint: 'Use a JPEG or PNG photo under 5 MB. Screenshot it or compress it, then try again.',
  },
  video: {
    kind: 'video',
    label: 'Video',
    maxBytes: 16 * 1024 * 1024,
    mimeTypes: ['video/mp4', 'video/3gpp'],
    fixHint: 'Use an MP4 video under 16 MB (shorter or lower quality). WhatsApp rejects most MOV/HEVC files.',
  },
  document: {
    kind: 'document',
    label: 'Document',
    maxBytes: 100 * 1024 * 1024,
    mimeTypes: [
      'application/pdf',
      'text/plain',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ],
    fixHint: 'Use a PDF, Word, Excel, PowerPoint or text file under 100 MB.',
  },
};

export const WHATSAPP_CAPTION_MAX = 1024;
export const WHATSAPP_MEDIA_ACCEPT =
  'image/jpeg,image/png,image/webp,video/mp4,video/3gpp,application/pdf';

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return 'unknown size';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function mediaKindForMime(mimeType: string | null | undefined): WhatsAppMediaKind | null {
  const mime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  for (const rule of Object.values(WHATSAPP_MEDIA_RULES)) {
    if (rule.mimeTypes.includes(mime)) return rule.kind;
  }
  return null;
}

export interface MediaValidation {
  ok: boolean;
  kind?: WhatsAppMediaKind;
  /** Plain-language error with the fix, safe to show the client. */
  error?: string;
}

export function validateWhatsAppMedia(input: {
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  caption?: string | null;
}): MediaValidation {
  const kind = mediaKindForMime(input.mimeType);
  if (!kind) {
    return {
      ok: false,
      error: `WhatsApp cannot send that file type${input.fileName ? ` (${input.fileName})` : ''}. Send a JPEG/PNG image (max 5 MB), an MP4 video (max 16 MB), or a PDF document (max 100 MB).`,
    };
  }
  const rule = WHATSAPP_MEDIA_RULES[kind];
  const size = Number(input.sizeBytes || 0);
  if (!size || size <= 0) {
    return { ok: false, kind, error: 'That file looks empty. Choose the file again and retry.' };
  }
  if (size > rule.maxBytes) {
    return {
      ok: false,
      kind,
      error: `${rule.label} is too large for WhatsApp: ${formatFileSize(size)} (limit ${formatFileSize(rule.maxBytes)}). ${rule.fixHint}`,
    };
  }
  const caption = String(input.caption || '');
  if (caption.length > WHATSAPP_CAPTION_MAX) {
    return {
      ok: false,
      kind,
      error: `Caption is too long for WhatsApp: ${caption.length} characters (limit ${WHATSAPP_CAPTION_MAX}). Shorten it and send the rest as a follow-up message.`,
    };
  }
  return { ok: true, kind };
}

/** Map Meta media error codes to plain fixes. Unknown errors pass through. */
export function plainWhatsAppMediaError(raw: string | null | undefined): string {
  const text = String(raw || '');
  if (/131052|media.*(too large|size)|file size/i.test(text)) {
    return 'WhatsApp rejected the file size. Images max 5 MB, videos max 16 MB, documents max 100 MB — compress it and retry.';
  }
  if (/131053|unsupported media|media type|mime/i.test(text)) {
    return 'WhatsApp rejected that file type or format. Use JPEG/PNG for images and MP4 (H.264) for videos, then retry.';
  }
  if (/131047|24.hour|re-engagement|window/i.test(text)) {
    return 'Outside the 24-hour WhatsApp window. Media can only be sent after the customer messages you again, or use an approved template.';
  }
  if (/media.*(not found|expired)|object.*does not exist/i.test(text)) {
    return 'That uploaded file expired on WhatsApp (uploads last about 30 days). Re-upload the catalogue photo/video in Settings → Catalogue, then send again.';
  }
  return text || 'WhatsApp could not send that media. Check the file and try again.';
}

/** Caption for a catalogue item: name, price, description — capped. */
export function catalogueCaption(item: {
  name: string;
  description?: string | null;
  price?: number | null;
  currency?: string | null;
}): string {
  const price =
    item.price != null && Number.isFinite(Number(item.price))
      ? `${item.currency || 'NGN'} ${Number(item.price).toLocaleString('en-NG')}`
      : null;
  const lines = [item.name.trim(), price, item.description?.trim() || null].filter(Boolean);
  return lines.join('\n').slice(0, WHATSAPP_CAPTION_MAX);
}

/**
 * Inbound WhatsApp media extraction.
 *
 * Attachments are first-class message parts (generic shared-inbox
 * pattern): a customer photo/video/voice note/document must display
 * in the thread, not collapse to "[Image attachment received]".
 * The webhook stores the Meta media id; the inbox streams the bytes
 * through an authenticated, tenant-scoped proxy, so no public URL
 * ever exposes customer media.
 */

export type InboundMediaKind = 'image' | 'video' | 'audio' | 'document' | 'sticker';

export interface InboundMedia {
  kind: InboundMediaKind;
  metaMediaId: string;
  mimeType: string | null;
  fileName: string | null;
  caption: string | null;
}

const KINDS: InboundMediaKind[] = ['image', 'video', 'audio', 'document', 'sticker'];

/** Extract media part from a WhatsApp Cloud API webhook message. Pure. */
export function extractInboundMedia(message: any): InboundMedia | null {
  if (!message || typeof message !== 'object') return null;
  // Voice notes arrive as type "audio" with voice:true, or a "voice" part.
  const voice = message.voice;
  if (voice?.id) {
    return {
      kind: 'audio',
      metaMediaId: String(voice.id),
      mimeType: voice.mime_type ? String(voice.mime_type) : null,
      fileName: null,
      caption: null,
    };
  }
  for (const kind of KINDS) {
    const part = message[kind];
    if (part?.id) {
      return {
        kind,
        metaMediaId: String(part.id),
        mimeType: part.mime_type ? String(part.mime_type) : null,
        fileName: part.filename ? String(part.filename) : null,
        caption: typeof part.caption === 'string' && part.caption.trim() ? part.caption.trim() : null,
      };
    }
  }
  return null;
}

/** Placeholder texts older messages carry instead of a caption. */
export function isMediaPlaceholder(content: string | null | undefined): boolean {
  const text = String(content || '').trim();
  return (
    /^\[(Image|Video|Voice\/Audio) attachment received\]$/.test(text) ||
    /^\[Document: .+\]$/.test(text) ||
    /^\[WhatsApp \w+ message received\]$/.test(text)
  );
}

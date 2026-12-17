import type { AiAttachment } from '../types';
import { parseFile } from './files';

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_IMAGE_EDGE = 1400;
const MAX_DOCUMENT_CHARS = 24_000;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp']);

function attachmentId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isImageAttachmentFile(file: File): boolean {
  return IMAGE_TYPES.has(file.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name);
}

function imageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This image could not be opened. Try a JPG, PNG, or WebP file.'));
    };
    image.src = url;
  });
}

async function compressImage(file: File): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('That image is larger than 12 MB. Try a smaller screenshot or photo.');
  }
  const image = await imageFromFile(file);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.naturalWidth, image.naturalHeight, 1));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser could not prepare the image.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  if (dataUrl.length > 1_600_000) dataUrl = canvas.toDataURL('image/jpeg', 0.62);
  return dataUrl;
}

export async function attachmentFromFile(file: File): Promise<AiAttachment> {
  if (isImageAttachmentFile(file)) {
    return {
      id: attachmentId(),
      kind: 'image',
      name: file.name || `photo-${Date.now()}.jpg`,
      mime: 'image/jpeg',
      size: file.size,
      dataUrl: await compressImage(file),
    };
  }

  const parsed = await parseFile(file);
  const text = parsed.text.trim();
  if (!text) {
    throw new Error(
      'No readable text was found in that file. If it is a scanned document, attach a photo or screenshot instead.'
    );
  }
  return {
    id: attachmentId(),
    kind: 'document',
    name: file.name || parsed.title || 'attachment',
    mime: file.type || 'application/octet-stream',
    size: file.size,
    text: text.slice(0, MAX_DOCUMENT_CHARS),
    truncated: text.length > MAX_DOCUMENT_CHARS,
  };
}

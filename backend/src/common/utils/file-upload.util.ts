/** Upload validation (blueprint §18). Storage itself is wired in Phase 1. */
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_QR_BYTES = 2 * 1024 * 1024;

export interface UploadCheck {
  ok: boolean;
  reason?: string;
}

export function validateImageUpload(mimeType: string, sizeBytes: number): UploadCheck {
  if (!ALLOWED_IMAGE_TYPES.includes(mimeType)) {
    return { ok: false, reason: `Unsupported file type: ${mimeType}. Use JPEG, PNG or WebP.` };
  }
  if (sizeBytes > MAX_IMAGE_BYTES) {
    return { ok: false, reason: `File too large: ${sizeBytes} bytes (max ${MAX_IMAGE_BYTES}).` };
  }
  return { ok: true };
}

export function validateQrUpload(mimeType: string, sizeBytes: number): UploadCheck {
  if (!ALLOWED_IMAGE_TYPES.includes(mimeType)) {
    return { ok: false, reason: `Unsupported file type: ${mimeType}. Use JPEG, PNG or WebP.` };
  }
  if (sizeBytes > MAX_QR_BYTES) {
    return { ok: false, reason: `File too large: ${sizeBytes} bytes (max ${MAX_QR_BYTES}).` };
  }
  return { ok: true };
}

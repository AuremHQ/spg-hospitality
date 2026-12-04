import * as QRCode from 'qrcode';

/** QR helpers (blueprint §18): restaurant QR, table QR, SPG install QR. */
export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 2, width: 512 });
}

export async function generateQrSvg(payload: string): Promise<string> {
  return QRCode.toString(payload, { type: 'svg', errorCorrectionLevel: 'M', margin: 2 });
}

export function restaurantQrPayload(restaurantId: string): string {
  return `spg://restaurant/${restaurantId}`;
}

export function tableQrPayload(restaurantId: string, tableId: string): string {
  return `spg://restaurant/${restaurantId}/table/${tableId}`;
}

export function installQrPayload(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, '')}/install`;
}

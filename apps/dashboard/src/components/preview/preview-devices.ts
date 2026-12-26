/** The reference devices of docs/app.md, in CSS pixels. */
export const PREVIEW_DEVICES = {
  iphone: { name: "iPhone", width: 402, height: 874 },
  ipad: { name: "iPad", width: 820, height: 1180 },
  macbook: { name: "MacBook", width: 1470, height: 956 },
  "4k": { name: "4K", width: 3840, height: 2160 },
} as const;
export type PreviewDevice = keyof typeof PREVIEW_DEVICES;

const STORAGE_KEY = "jannegoebel-dashboard-preview-device";

/** The device chosen in this browser, if any; storage may be unavailable, as in `theme.ts`. */
export function readPreviewDevice(): PreviewDevice | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored && Object.hasOwn(PREVIEW_DEVICES, stored) ? (stored as PreviewDevice) : null;
  } catch {
    return null;
  }
}

export function storePreviewDevice(device: PreviewDevice): void {
  try {
    localStorage.setItem(STORAGE_KEY, device);
  } catch {
    // The choice then lasts until the editor is left.
  }
}

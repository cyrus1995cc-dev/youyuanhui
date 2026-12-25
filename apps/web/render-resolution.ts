import type Phaser from 'phaser';

const DESKTOP_PIXEL_BUDGET = 4_500_000;

/** Keep the park crisp at fractional desktop DPI without making large
 * buffers unbounded. Keep the current mobile cap and native 1× output. */
export function parkRenderScale(width: number, height: number, density: number, coarsePointer: boolean) {
  const dpr = Number.isFinite(density) ? Math.max(1, density) : 1;
  const compact = width < 900 || (coarsePointer && height < 900);
  if (compact) return Math.min(dpr, 2);
  const ceiling = Math.sqrt(DESKTOP_PIXEL_BUDGET / Math.max(1, width * height));
  return Math.max(1, Math.min(dpr, 2, ceiling));
}

export function logicalCameraSize(camera: Pick<Phaser.Cameras.Scene2D.Camera, 'width' | 'height'>, scale: number) {
  const safeScale = Math.max(1, scale || 1);
  return { width: Math.round(camera.width / safeScale), height: Math.round(camera.height / safeScale) };
}

export function logicalCameraZoom(camera: Pick<Phaser.Cameras.Scene2D.Camera, 'zoom'>, scale: number) {
  return camera.zoom / Math.max(1, scale || 1);
}

export function renderBufferSize(root: HTMLElement) {
  const {clientWidth, clientHeight} = root;
  const scale = parkRenderScale(clientWidth, clientHeight, window.devicePixelRatio, window.matchMedia('(pointer: coarse)').matches);
  return {
    scale,
    width: Math.max(1, Math.round(clientWidth * scale)),
    height: Math.max(1, Math.round(clientHeight * scale)),
  };
}

/**
 * ============================================================================
 * FOOTBITO — 2.5D TRAPEZOIDAL PITCH PROJECTION & CLAMPED CAMERA MATH
 * ============================================================================
 * Maps logical pitch coordinates:
 *   x ∈ [0, 100]  (left goal line -> right goal line; allows slight net overshoot)
 *   y ∈ [0, 100]  (top touchline -> bottom touchline)
 *   z >= 0        (vertical elevation in pitch units)
 * onto the exact measured inner turf trapezoid of `public/match/stadium-25d.webp`
 * (1024×640, 16:10 aspect ratio).
 */

export const STADIUM_BASE_W = 1024;
export const STADIUM_BASE_H = 640;

export interface NormPoint {
  x: number;
  y: number;
}

/**
 * Exact normalized corners of the playable white-lined pitch trapezoid inside
 * `public/match/stadium-25d.webp`, leaving natural turf margin inside the ad boards
 * and room behind both goal lines for the 2.5D goal nets.
 */
export const PITCH_TRAPEZOID: Readonly<{
  topLeft: NormPoint;
  topRight: NormPoint;
  bottomLeft: NormPoint;
  bottomRight: NormPoint;
}> = {
  topLeft: { x: 0.145, y: 0.285 },
  topRight: { x: 0.855, y: 0.285 },
  bottomLeft: { x: 0.052, y: 0.935 },
  bottomRight: { x: 0.948, y: 0.935 },
};

export const DEPTH_SCALE_TOP = 0.84;
export const DEPTH_SCALE_BOTTOM = 1.08;

/** Target sprite height as a fraction of canvas height at mid-pitch (y = 50) */
export const PLAYER_SPRITE_HEIGHT_RATIO = 0.095;

export interface ProjectedPitchPoint {
  /** Projected screen X in canvas pixels */
  sx: number;
  /** Projected screen Y in canvas pixels (elevated by z) */
  sy: number;
  /** Ground-plane shadow Y in canvas pixels (z = 0) */
  groundY: number;
  /** Depth perspective multiplier (0.84 at top touchline .. 1.08 at bottom) */
  depthScale: number;
}

/**
 * Bilinear trapezoidal projection from logical pitch `(x, y, z)` to canvas pixels.
 */
export function projectToPitch(
  x: number,
  y: number,
  z = 0,
  canvasW = STADIUM_BASE_W,
  canvasH = STADIUM_BASE_H
): ProjectedPitchPoint {
  const u = x / 100;
  const v = Math.max(-0.08, Math.min(1.08, y / 100));

  const leftX =
    PITCH_TRAPEZOID.topLeft.x +
    (PITCH_TRAPEZOID.bottomLeft.x - PITCH_TRAPEZOID.topLeft.x) * v;
  const rightX =
    PITCH_TRAPEZOID.topRight.x +
    (PITCH_TRAPEZOID.bottomRight.x - PITCH_TRAPEZOID.topRight.x) * v;
  const normX = leftX + (rightX - leftX) * u;
  const normY =
    PITCH_TRAPEZOID.topLeft.y +
    (PITCH_TRAPEZOID.bottomLeft.y - PITCH_TRAPEZOID.topLeft.y) * v;

  const clampedV = Math.max(0, Math.min(1, v));
  const depthScale =
    DEPTH_SCALE_TOP + (DEPTH_SCALE_BOTTOM - DEPTH_SCALE_TOP) * clampedV;

  const sx = normX * canvasW;
  const groundY = normY * canvasH;
  const zLift = Math.max(0, z) * (canvasH * 0.0058) * depthScale;
  const sy = groundY - zLift;

  return { sx, sy, groundY, depthScale };
}

export interface CameraTransform {
  zoom: number;
  translateX: number;
  translateY: number;
}

/**
 * Computes a strictly clamped 2D camera transform `(zoom, translateX, translateY)`
 * centered on logical pitch point `(focusX, focusY)` so the stadium background
 * NEVER exposes black bars outside `[0..canvasW, 0..canvasH]`.
 */
export function computeClampedCameraTransform(
  zoom: number,
  focusX: number,
  focusY: number,
  canvasW: number,
  canvasH: number
): CameraTransform {
  const z = Math.max(1.0, Math.min(1.3, zoom));
  if (z <= 1.0005) {
    return { zoom: 1, translateX: 0, translateY: 0 };
  }
  const focus = projectToPitch(focusX, focusY, 0, canvasW, canvasH);
  // Desired top-left world offset so `focus` lands near viewport center
  let tx = canvasW / 2 - focus.sx * z;
  let ty = canvasH / 2 - focus.sy * z;

  // Strictly clamp so [0..canvasW] and [0..canvasH] stay fully covered by stadium
  const minTx = canvasW - canvasW * z;
  const minTy = canvasH - canvasH * z;
  tx = Math.max(minTx, Math.min(0, tx));
  ty = Math.max(minTy, Math.min(0, ty));

  return { zoom: z, translateX: tx, translateY: ty };
}

export type RulerGeometry = {
  x: number;
  y: number;
  angle: number; // degrees
  length: number; // px
};

export const PX_PER_CM = 37.8;

/**
 * Snap a world-space point onto the ruler's top straight edge if within `threshold` px.
 * Returns snapped point + distance along the ruler in px (null when outside edge).
 */
export function snapPointToRulerEdge(
  px: number,
  py: number,
  ruler: RulerGeometry,
  threshold = 22
): { x: number; y: number; distAlong: number; snapped: boolean } {
  const rad = (ruler.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - ruler.x;
  const dy = py - ruler.y;

  // Project into ruler local coordinates (top edge is y_local = 0)
  const localX = dx * cos + dy * sin;
  const localY = -dx * sin + dy * cos;

  if (localX >= -14 && localX <= ruler.length + 14 && Math.abs(localY) <= threshold) {
    const clampedX = Math.max(0, Math.min(ruler.length, localX));
    return {
      x: ruler.x + clampedX * cos,
      y: ruler.y + clampedX * sin,
      distAlong: clampedX,
      snapped: true,
    };
  }

  return { x: px, y: py, distAlong: 0, snapped: false };
}

/**
 * Snap angle to nearest `step` degrees (default 15 deg) unless freeMode (Shift) is active.
 */
export function snapAngle(angleDeg: number, freeMode = false, step = 15): number {
  const normalized = ((angleDeg % 360) + 540) % 360 - 180;
  if (freeMode) return Math.round(normalized * 2) / 2;
  const nearest = Math.round(normalized / step) * step;
  return Math.abs(normalized - nearest) <= 4 ? nearest : Math.round(normalized);
}

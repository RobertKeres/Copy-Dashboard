export const LAYOUT_GRID_PX = 16;

export function snapScalar(n: number, g = LAYOUT_GRID_PX): number {
  return Math.round(n / g) * g;
}

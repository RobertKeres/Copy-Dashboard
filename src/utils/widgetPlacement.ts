export type CanvasAreaSize = { width: number; height: number };

/** Place widget so it is centered in the dashboard canvas (top-left of Rnd box). */
export function centerWidgetInCanvas(
  canvasWidth: number,
  canvasHeight: number,
  widgetWidth: number,
  widgetHeight: number
): { x: number; y: number } {
  const w = Math.max(0, canvasWidth);
  const h = Math.max(0, canvasHeight);
  if (w <= 0 || h <= 0) {
    return { x: 48, y: 48 };
  }
  const x = Math.round((w - widgetWidth) / 2);
  const y = Math.round((h - widgetHeight) / 2);
  return {
    x: Math.max(0, x),
    y: Math.max(0, y),
  };
}

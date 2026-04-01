let canvas: HTMLCanvasElement | null = null;

function getContext(): CanvasRenderingContext2D {
  if (!canvas) canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable");
  return ctx;
}

/** Widest single-line width for `text` (splits on newlines). */
export function measureMaxLineWidth(text: string, font: string): number {
  if (!text) return 0;
  const ctx = getContext();
  ctx.font = font;
  let m = 0;
  for (const line of text.split("\n")) {
    m = Math.max(m, ctx.measureText(line).width);
  }
  return m;
}

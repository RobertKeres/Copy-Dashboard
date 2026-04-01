import { measureMaxLineWidth } from "./measureTextWidth";

/** Matches list header label input: 12px medium */
export const LIST_COL_HEADER_FONT =
  '500 12px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
/** Matches list cell body */
export const LIST_COL_CELL_FONT =
  '400 13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

/** Grip + checkbox + gaps + label input padding/border + th horizontal padding */
export const LIST_COL_HEADER_FIXED = 78;
export const LIST_COL_CELL_HORIZONTAL = 36;
export const LIST_COL_GRIP_WIDTH = 28;

export function listColumnMinWidth(
  col: { id: string; label: string },
  rows: { cells: Record<string, string> }[]
): number {
  const wLabel = measureMaxLineWidth(col.label, LIST_COL_HEADER_FONT);
  const wCells = rows.map((r) =>
    measureMaxLineWidth(r.cells[col.id] ?? "", LIST_COL_CELL_FONT)
  );
  const wText = Math.max(wLabel, wCells.length ? Math.max(...wCells) : 0);
  const fromHeader = LIST_COL_HEADER_FIXED + wText;
  const fromCell = LIST_COL_CELL_HORIZONTAL + wText;
  return Math.ceil(Math.max(fromHeader, fromCell, 72));
}

export function listTableContentMinWidth(
  columns: { id: string; label: string; order: number }[],
  rows: { cells: Record<string, string> }[]
): number {
  const sorted = [...columns].sort((a, b) => a.order - b.order);
  let w = LIST_COL_GRIP_WIDTH;
  for (const c of sorted) {
    w += listColumnMinWidth(c, rows);
  }
  return w;
}

/**
 * Outer widget size (Rnd) so default list content fits without clipping.
 * Mirrors padding in ListWidget + widget chrome strip.
 */
export function listWidgetSuggestedOuterSize(
  columns: { id: string; label: string; order: number }[],
  rows: { cells: Record<string, string> }[]
): { width: number; height: number } {
  const tableW = listTableContentMinWidth(columns, rows);
  const listHorizontalPad = 16;
  const shellBorder = 2;
  const width = Math.min(
    1200,
    Math.max(320, tableW + listHorizontalPad + shellBorder)
  );

  const toolbarH = 40;
  const tableHeaderH = 42;
  const rowH = 44;
  const listVerticalPad = 14;
  const chromeStrip = 34;
  const tableBodyH = tableHeaderH + Math.max(1, rows.length) * rowH;
  const contentH = toolbarH + tableBodyH + listVerticalPad;
  const height = Math.min(
    720,
    Math.max(220, chromeStrip + contentH + shellBorder)
  );

  return { width, height };
}

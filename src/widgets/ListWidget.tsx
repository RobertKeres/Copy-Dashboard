import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { useClickOutside } from "@/hooks/useClickOutside";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, FileDown, FileUp, GripVertical } from "lucide-react";
import { copyText } from "@/utils/clipboard";
import { delimiterToString } from "@/utils/delimiter";
import { listColumnMinWidth } from "@/utils/listColumnLayout";
import {
  buildListFromMatrix,
  downloadListCsv,
  downloadListSpreadsheet,
  readFirstSheetMatrix,
} from "@/utils/listSpreadsheet";
import type { ListWidget as LW } from "@/types/schema";
import { useDashboardActions, useStore } from "@/state/store";
import { newId } from "@/utils/id";
import { WidgetChrome } from "./WidgetChrome";

type Props = {
  widget: LW;
  dashboardId: string;
  onToast: (msg: string) => void;
};

type ListCtxMenu =
  | { kind: "col"; colId: string; x: number; y: number }
  | { kind: "row"; rowId: string; x: number; y: number };

/** Above widgets (Rnd transform + .widget-shell overflow) — menu is portaled to body. */
const LIST_CTX_MENU_Z = 200000;

function listColThDimensions(widthPx: number) {
  return {
    width: widthPx,
    minWidth: widthPx,
    maxWidth: widthPx,
    boxSizing: "border-box" as const,
    position: "relative" as const,
  };
}

function listColThChrome() {
  return {
    padding: "6px 8px",
    borderBottom: "1px solid var(--border)",
    fontSize: 12,
    fontWeight: 500,
    color: "var(--text-muted)",
    textAlign: "left" as const,
    verticalAlign: "middle" as const,
  };
}

function SortableColHeader({
  id,
  widthPx,
  onContextMenuColumn,
  children,
}: {
  id: string;
  widthPx: number;
  onContextMenuColumn?: (e: ReactMouseEvent, colId: string) => void;
  children: (args: {
    setActivatorNodeRef: (el: HTMLElement | null) => void;
    listeners: HTMLAttributes<HTMLElement> | undefined;
  }) => React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `c:${id}` });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    ...listColThDimensions(widthPx),
  };
  return (
    <th
      ref={setNodeRef}
      style={{
        ...style,
        ...listColThChrome(),
      }}
      {...attributes}
      onContextMenu={(e) => onContextMenuColumn?.(e, id)}
    >
      {children({ setActivatorNodeRef, listeners })}
    </th>
  );
}

function SortableRow({
  id,
  onContextMenuRow,
  children,
}: {
  id: string;
  onContextMenuRow?: (e: ReactMouseEvent, rowId: string) => void;
  children: (handleProps: {
    setActivatorNodeRef: (el: HTMLElement | null) => void;
    listeners: HTMLAttributes<HTMLElement>;
    attributes: Record<string, unknown>;
  }) => React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `r:${id}` });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };
  return (
    <tr
      ref={setNodeRef}
      style={style}
      {...attributes}
      onContextMenu={(e) => onContextMenuRow?.(e, id)}
    >
      {children({
        setActivatorNodeRef,
        listeners: { ...(listeners ?? {}) },
        attributes: {},
      })}
    </tr>
  );
}

function ColumnHeaderInner({
  col,
  setColumnCopyEnabled,
  setColumnLabel,
  setActivatorNodeRef,
  listeners,
}: {
  col: LW["columns"][0];
  setColumnCopyEnabled: (id: string, v: boolean) => void;
  setColumnLabel: (id: string, v: string) => void;
  setActivatorNodeRef: (el: HTMLElement | null) => void;
  listeners: HTMLAttributes<HTMLElement> | undefined;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...(listeners ?? {})}
        className="icon-btn"
        title="Drag to reorder column"
        aria-label="Drag to reorder column"
        style={{
          width: 24,
          height: 28,
          flexShrink: 0,
          cursor: "grab",
        }}
      >
        <GripVertical size={14} strokeWidth={1.5} />
      </button>
      <input
        type="checkbox"
        checked={col.copyEnabled}
        onChange={(e) => setColumnCopyEnabled(col.id, e.target.checked)}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        title="Include this column when copying a row"
        aria-label={`Include ${col.label} when copying row`}
        style={{
          width: 16,
          height: 16,
          flexShrink: 0,
          cursor: "pointer",
        }}
      />
      <input
        type="text"
        value={col.label}
        onChange={(e) => setColumnLabel(col.id, e.target.value)}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        aria-label="Column name"
        style={{
          flex: 1,
          minWidth: 48,
          width: 0,
          padding: "4px 6px",
          borderRadius: 6,
          border: "1px solid var(--border)",
          background: "var(--surface)",
          fontSize: 12,
          fontWeight: 500,
          color: "var(--text)",
        }}
      />
    </div>
  );
}

const ROW_COPY_DEBOUNCE_MS = 240;

export function ListWidgetView({ widget, dashboardId, onToast }: Props) {
  const { state } = useStore();
  const { updateWidget } = useDashboardActions();
  const [editing, setEditing] = useState(false);
  const [rowFilter, setRowFilter] = useState("");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const [listCtx, setListCtx] = useState<ListCtxMenu | null>(null);
  const [editCell, setEditCell] = useState<{
    rowId: string;
    colId: string;
  } | null>(null);
  const rowCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useClickOutside(sortMenuRef, sortMenuOpen, () => setSortMenuOpen(false));

  const listTableRef = useRef<HTMLTableElement>(null);
  const listCtxMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!listCtx) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setListCtx(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [listCtx]);

  /** Close on outside click; do not block right-clicks on the table (new column/row menu). */
  useEffect(() => {
    if (!listCtx) return;
    const onPointerDownCapture = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const t = e.target as Node;
      if (listCtxMenuRef.current?.contains(t)) return;
      setListCtx(null);
    };
    const onContextMenuCapture = (e: MouseEvent) => {
      const t = e.target as Node;
      if (listCtxMenuRef.current?.contains(t)) return;
      if (listTableRef.current?.contains(t)) return;
      setListCtx(null);
    };
    document.addEventListener("pointerdown", onPointerDownCapture, true);
    document.addEventListener("contextmenu", onContextMenuCapture, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDownCapture, true);
      document.removeEventListener("contextmenu", onContextMenuCapture, true);
    };
  }, [listCtx]);

  const openColumnContextMenu = useCallback((e: ReactMouseEvent, colId: string) => {
    e.preventDefault();
    setSortMenuOpen(false);
    const pad = 8;
    const mw = 200;
    const mh = 48;
    const x = Math.min(e.clientX, window.innerWidth - mw - pad);
    const y = Math.min(e.clientY, window.innerHeight - mh - pad);
    setListCtx({ kind: "col", colId, x, y });
  }, []);

  const openRowContextMenu = useCallback((e: ReactMouseEvent, rowId: string) => {
    e.preventDefault();
    setSortMenuOpen(false);
    const pad = 8;
    const mw = 200;
    const mh = 48;
    const x = Math.min(e.clientX, window.innerWidth - mw - pad);
    const y = Math.min(e.clientY, window.innerHeight - mh - pad);
    setListCtx({ kind: "row", rowId, x, y });
  }, []);

  const [liveColResize, setLiveColResize] = useState<{
    colId: string;
    width: number;
  } | null>(null);
  const widgetRef = useRef(widget);
  widgetRef.current = widget;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const sortedCols = useMemo(
    () => [...widget.columns].sort((a, b) => a.order - b.order),
    [widget.columns]
  );
  const sortedRows = useMemo(
    () => [...widget.rows].sort((a, b) => a.order - b.order),
    [widget.rows]
  );

  const colItems = useMemo(() => sortedCols.map((c) => `c:${c.id}`), [sortedCols]);
  const rowItems = useMemo(() => sortedRows.map((r) => `r:${r.id}`), [sortedRows]);

  const rowFilterTrim = rowFilter.trim().toLowerCase();
  const rowFilterActive = rowFilterTrim.length > 0;

  const rowMatchesFilter = useCallback(
    (row: (typeof sortedRows)[0]) => {
      if (!rowFilterTrim) return true;
      for (const c of sortedCols) {
        const v = (row.cells[c.id] ?? "").toLowerCase();
        if (v.includes(rowFilterTrim)) return true;
      }
      return false;
    },
    [sortedCols, rowFilterTrim]
  );

  const displayRows = useMemo(() => {
    if (!rowFilterActive) return sortedRows;
    return sortedRows.filter(rowMatchesFilter);
  }, [rowFilterActive, rowMatchesFilter, sortedRows]);

  const measuredMinByColId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of sortedCols) {
      map[c.id] = listColumnMinWidth(c, sortedRows);
    }
    return map;
  }, [sortedCols, sortedRows]);

  const storedWidth = useCallback(
    (col: (typeof sortedCols)[0]) => {
      const min = measuredMinByColId[col.id] ?? 72;
      const user = col.widthPx;
      return Math.max(min, user ?? 0);
    },
    [measuredMinByColId]
  );

  const displayWidth = useCallback(
    (col: (typeof sortedCols)[0]) => {
      if (liveColResize?.colId === col.id) return liveColResize.width;
      return storedWidth(col);
    },
    [liveColResize, storedWidth]
  );

  const joinRow = useCallback(
    (rowId: string) => {
      const row = widget.rows.find((r) => r.id === rowId);
      if (!row) return "";
      const delim = delimiterToString(
        state.ui.listRowDelimiter,
        state.ui.customDelimiter
      );
      const parts: string[] = [];
      for (const c of sortedCols) {
        if (!c.copyEnabled) continue;
        parts.push(row.cells[c.id] ?? "");
      }
      return parts.join(delim);
    },
    [sortedCols, state.ui.customDelimiter, state.ui.listRowDelimiter, widget.rows]
  );

  const joinRowRef = useRef(joinRow);
  joinRowRef.current = joinRow;

  const cancelScheduledRowCopy = useCallback(() => {
    if (rowCopyTimerRef.current) {
      clearTimeout(rowCopyTimerRef.current);
      rowCopyTimerRef.current = null;
    }
  }, []);

  const scheduleRowCopy = useCallback(
    (rowId: string) => {
      cancelScheduledRowCopy();
      rowCopyTimerRef.current = setTimeout(() => {
        rowCopyTimerRef.current = null;
        void (async () => {
          try {
            await copyText(joinRowRef.current(rowId));
          } catch {
            onToast("Could not copy to clipboard");
          }
        })();
      }, ROW_COPY_DEBOUNCE_MS);
    },
    [cancelScheduledRowCopy, onToast]
  );

  useEffect(() => {
    return () => cancelScheduledRowCopy();
  }, [cancelScheduledRowCopy]);

  const startColResize = useCallback(
    (e: React.PointerEvent, colId: string) => {
      e.preventDefault();
      e.stopPropagation();
      const col = widgetRef.current.columns.find((c) => c.id === colId);
      if (!col) return;
      const min = measuredMinByColId[colId] ?? 72;
      const user = col.widthPx;
      const startW = Math.max(min, user ?? 0);
      const startX = e.clientX;
      const pendingW = { current: startW };

      const onMove = (ev: PointerEvent) => {
        const next = Math.max(
          min,
          Math.round(startW + (ev.clientX - startX))
        );
        pendingW.current = next;
        setLiveColResize({ colId, width: next });
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        const w = widgetRef.current;
        const finalW = pendingW.current;
        updateWidget(dashboardId, w.id, {
          columns: w.columns.map((c) =>
            c.id === colId ? { ...c, widthPx: finalW } : c
          ),
        });
        setLiveColResize(null);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      setLiveColResize({ colId, width: startW });
    },
    [dashboardId, measuredMinByColId, updateWidget]
  );

  const resetColWidth = useCallback(
    (colId: string) => {
      updateWidget(dashboardId, widget.id, {
        columns: widget.columns.map((c) =>
          c.id === colId ? { ...c, widthPx: null } : c
        ),
      });
    },
    [dashboardId, updateWidget, widget.columns, widget.id]
  );

  const onDragEnd = useCallback(
    (e: DragEndEvent) => {
      const { active, over } = e;
      if (!over || active.id === over.id) return;
      const aid = String(active.id);
      const oid = String(over.id);
      if (aid.startsWith("c:") && oid.startsWith("c:")) {
        const aId = aid.slice(2);
        const oId = oid.slice(2);
        const order = sortedCols.map((c) => c.id);
        const i = order.indexOf(aId);
        const j = order.indexOf(oId);
        if (i < 0 || j < 0) return;
        const next = [...order];
        next.splice(i, 1);
        next.splice(j, 0, aId);
        const newCols = widget.columns.map((c) => ({
          ...c,
          order: next.indexOf(c.id),
        }));
        updateWidget(dashboardId, widget.id, { columns: newCols });
        return;
      }
      if (aid.startsWith("r:") && oid.startsWith("r:")) {
        const aId = aid.slice(2);
        const oId = oid.slice(2);
        const order = sortedRows.map((r) => r.id);
        const i = order.indexOf(aId);
        const j = order.indexOf(oId);
        if (i < 0 || j < 0) return;
        const next = [...order];
        next.splice(i, 1);
        next.splice(j, 0, aId);
        const newRows = widget.rows.map((r) => ({
          ...r,
          order: next.indexOf(r.id),
        }));
        updateWidget(dashboardId, widget.id, { rows: newRows });
      }
    },
    [
      dashboardId,
      sortedCols,
      sortedRows,
      updateWidget,
      widget.columns,
      widget.id,
      widget.rows,
    ]
  );

  const addColumn = useCallback(() => {
    const cid = newId();
    const maxO = Math.max(-1, ...widget.columns.map((c) => c.order));
    const n = widget.columns.length + 1;
    updateWidget(dashboardId, widget.id, {
      columns: [
        ...widget.columns,
        {
          id: cid,
          label: `Column ${n}`,
          copyEnabled: true,
          order: maxO + 1,
          widthPx: null,
        },
      ],
      rows: widget.rows.map((r) => ({
        ...r,
        cells: { ...r.cells, [cid]: "" },
      })),
    });
  }, [dashboardId, updateWidget, widget.columns, widget.id, widget.rows]);

  const addRow = useCallback(() => {
    const rid = newId();
    const cells: Record<string, string> = {};
    for (const c of widget.columns) cells[c.id] = "";
    const maxO = Math.max(-1, ...widget.rows.map((r) => r.order));
    updateWidget(dashboardId, widget.id, {
      rows: [...widget.rows, { id: rid, cells, order: maxO + 1 }],
    });
  }, [dashboardId, updateWidget, widget.columns, widget.id, widget.rows]);

  const deleteColumn = useCallback(
    (colId: string) => {
      if (widget.columns.length <= 1) {
        onToast("Keep at least one column");
        return;
      }
      const nextCols = widget.columns.filter((c) => c.id !== colId);
      const byOrder = [...nextCols].sort((a, b) => a.order - b.order);
      const renumbered = byOrder.map((c, i) => ({ ...c, order: i }));
      updateWidget(dashboardId, widget.id, {
        columns: renumbered,
        rows: widget.rows.map((r) => {
          const { [colId]: _removed, ...cells } = r.cells;
          return { ...r, cells };
        }),
      });
    },
    [dashboardId, onToast, updateWidget, widget.columns, widget.id, widget.rows]
  );

  const deleteRow = useCallback(
    (rowId: string) => {
      const nextRows = widget.rows.filter((r) => r.id !== rowId);
      const byOrder = [...nextRows].sort((a, b) => a.order - b.order);
      const renumbered = byOrder.map((r, i) => ({ ...r, order: i }));
      updateWidget(dashboardId, widget.id, { rows: renumbered });
    },
    [dashboardId, updateWidget, widget.id, widget.rows]
  );

  const setCell = useCallback(
    (rowId: string, colId: string, value: string) => {
      updateWidget(dashboardId, widget.id, {
        rows: widget.rows.map((r) =>
          r.id === rowId ? { ...r, cells: { ...r.cells, [colId]: value } } : r
        ),
      });
    },
    [dashboardId, updateWidget, widget.id, widget.rows]
  );

  const setColumnLabel = useCallback(
    (colId: string, label: string) => {
      updateWidget(dashboardId, widget.id, {
        columns: widget.columns.map((c) =>
          c.id === colId ? { ...c, label } : c
        ),
      });
    },
    [dashboardId, updateWidget, widget.columns, widget.id]
  );

  const setColumnCopyEnabled = useCallback(
    (colId: string, copyEnabled: boolean) => {
      updateWidget(dashboardId, widget.id, {
        columns: widget.columns.map((c) =>
          c.id === colId ? { ...c, copyEnabled } : c
        ),
      });
    },
    [dashboardId, updateWidget, widget.columns, widget.id]
  );

  const sortRowsByColumn = useCallback(
    (colId: string, dir: "asc" | "desc") => {
      const ranked = [...widget.rows].sort((a, b) => {
        const va = a.cells[colId] ?? "";
        const vb = b.cells[colId] ?? "";
        const cmp = va.localeCompare(vb, undefined, { sensitivity: "base" });
        if (cmp !== 0) return dir === "asc" ? cmp : -cmp;
        return a.order - b.order;
      });
      const nextOrder = new Map(ranked.map((r, i) => [r.id, i] as const));
      updateWidget(dashboardId, widget.id, {
        rows: widget.rows.map((r) => ({
          ...r,
          order: nextOrder.get(r.id) ?? r.order,
        })),
      });
      setSortMenuOpen(false);
    },
    [dashboardId, updateWidget, widget.id, widget.rows]
  );

  const onImportSpreadsheet = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      try {
        const matrix = await readFirstSheetMatrix(file);
        const next = buildListFromMatrix(matrix);
        if (!next) {
          onToast("That spreadsheet appears to be empty");
          return;
        }
        updateWidget(dashboardId, widget.id, next);
      } catch {
        onToast("Could not read spreadsheet");
      }
    },
    [dashboardId, onToast, updateWidget, widget.id]
  );

  const onExportSpreadsheet = useCallback(async () => {
    try {
      await downloadListSpreadsheet(widgetRef.current);
    } catch {
      onToast("Could not export spreadsheet");
    }
  }, [onToast]);

  const onExportCsv = useCallback(() => {
    try {
      downloadListCsv(widgetRef.current);
    } catch {
      onToast("Could not export CSV");
    }
  }, [onToast]);

  const columnResizeHandle = (colId: string) => (
    <div
      role="separator"
      title="Drag to resize · Double-click to auto-fit width"
      aria-orientation="vertical"
      onPointerDown={(e) => startColResize(e, colId)}
      onDoubleClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        resetColWidth(colId);
      }}
      style={{
        position: "absolute",
        right: -4,
        top: 0,
        bottom: 0,
        width: 8,
        cursor: "col-resize",
        zIndex: 2,
        touchAction: "none",
      }}
    />
  );

  return (
    <WidgetChrome
      widget={widget}
      dashboardId={dashboardId}
      editing={editing}
      onEditingChange={setEditing}
    >
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
      >
        <div
          style={{
            height: "100%",
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            padding: "6px 8px 8px",
          }}
          onDoubleClick={(e) => {
            e.preventDefault();
            setEditing(true);
          }}
        >
          <div
            className="list-toolbar-row"
            onMouseDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <label className="list-toolbar-filter">
              <span className="sr-only">Filter rows by cell text</span>
              <input
                type="search"
                value={rowFilter}
                onChange={(e) => setRowFilter(e.target.value)}
                placeholder="Filter rows…"
                aria-label="Filter rows by cell text"
                enterKeyHint="search"
              />
            </label>
            <div className="list-toolbar-xls">
              <input
                ref={importFileRef}
                type="file"
                className="sr-only"
                accept=".csv,.xlsx,.xls,.xlsm,text/csv,application/csv,text/comma-separated-values,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                aria-hidden
                tabIndex={-1}
                onChange={onImportSpreadsheet}
              />
              <button
                type="button"
                className="list-toolbar-xls-btn"
                title="Import spreadsheet (.csv, .xlsx, or .xls). Replaces columns and rows from the first sheet / CSV."
                aria-label="Import spreadsheet from CSV or Excel"
                onClick={(e) => {
                  e.stopPropagation();
                  importFileRef.current?.click();
                }}
              >
                <FileUp size={18} strokeWidth={1.75} aria-hidden />
              </button>
              <button
                type="button"
                className="list-toolbar-xls-btn"
                title="Export table to Excel (.xlsx). Shift+click: UTF-8 CSV."
                aria-label="Export table to Excel. Shift+click to export CSV."
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.shiftKey) onExportCsv();
                  else void onExportSpreadsheet();
                }}
              >
                <FileDown size={18} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
            <div className="list-toolbar-actions" ref={sortMenuRef}>
              <div className="list-toolbar-sort">
                <button
                  type="button"
                  className="list-toolbar-text-btn"
                  aria-expanded={sortMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setSortMenuOpen((o) => !o)}
                >
                  Sort rows
                  <ChevronDown size={14} strokeWidth={1.75} aria-hidden />
                </button>
                {sortMenuOpen ? (
                  <div
                    className="list-toolbar-sort-menu"
                    role="menu"
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    {sortedCols.map((c) => (
                      <div key={c.id}>
                        <button
                          type="button"
                          className="list-toolbar-sort-item"
                          role="menuitem"
                          onClick={() => sortRowsByColumn(c.id, "asc")}
                        >
                          A → Z — {c.label}
                        </button>
                        <button
                          type="button"
                          className="list-toolbar-sort-item"
                          role="menuitem"
                          onClick={() => sortRowsByColumn(c.id, "desc")}
                        >
                          Z → A — {c.label}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                className="list-toolbar-text-btn"
                title="Add a column"
                aria-label="Add column"
                onClick={(e) => {
                  e.stopPropagation();
                  addColumn();
                }}
              >
                Add Column +
              </button>
              <button
                type="button"
                className="list-toolbar-text-btn"
                title="Add a row"
                aria-label="Add row"
                onClick={(e) => {
                  e.stopPropagation();
                  addRow();
                }}
              >
                Add Row +
              </button>
            </div>
          </div>
          <div style={{ flex: 1, overflow: "auto" }}>
            <table
              ref={listTableRef}
              style={{
                width: "max-content",
                maxWidth: "100%",
                borderCollapse: "collapse",
                fontSize: 13,
                tableLayout: "fixed",
              }}
            >
              <SortableContext
                items={colItems}
                strategy={horizontalListSortingStrategy}
              >
                <thead>
                  <tr>
                    <th style={{ width: 28, minWidth: 28 }} aria-hidden />
                    {sortedCols.map((c) => {
                      const w = displayWidth(c);
                      return (
                        <SortableColHeader
                          key={c.id}
                          id={c.id}
                          widthPx={w}
                          onContextMenuColumn={openColumnContextMenu}
                        >
                          {({ setActivatorNodeRef, listeners }) => (
                            <>
                              <ColumnHeaderInner
                                col={c}
                                setActivatorNodeRef={setActivatorNodeRef}
                                listeners={listeners}
                                setColumnCopyEnabled={setColumnCopyEnabled}
                                setColumnLabel={setColumnLabel}
                              />
                              {columnResizeHandle(c.id)}
                            </>
                          )}
                        </SortableColHeader>
                      );
                    })}
                  </tr>
                </thead>
              </SortableContext>
              {rowFilterActive ? (
                <tbody>
                  {displayRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(2, sortedCols.length + 1)}
                        style={{
                          padding: "16px 12px",
                          color: "var(--text-muted)",
                          fontSize: 13,
                          borderBottom: "1px solid var(--border)",
                        }}
                      >
                        No rows match this filter. Clear the search to see all
                        rows.
                      </td>
                    </tr>
                  ) : (
                    displayRows.map((r) => (
                      <tr
                        key={r.id}
                        onContextMenu={(e) => openRowContextMenu(e, r.id)}
                      >
                        <td
                          style={{
                            width: 28,
                            minWidth: 28,
                            padding: "4px 2px",
                            color: "var(--icon-muted)",
                            verticalAlign: "middle",
                            opacity: 0.45,
                          }}
                          title="Clear the row filter to reorder rows"
                        >
                          <GripVertical size={14} strokeWidth={1.5} aria-hidden />
                        </td>
                        {sortedCols.map((c) => {
                          const isEditing =
                            editCell?.rowId === r.id &&
                            editCell?.colId === c.id;
                          const val = r.cells[c.id] ?? "";
                          const cw = displayWidth(c);
                          return (
                            <td
                              key={c.id}
                              style={{
                                width: cw,
                                minWidth: cw,
                                maxWidth: cw,
                                boxSizing: "border-box",
                                borderBottom: "1px solid var(--border)",
                                padding: 4,
                                verticalAlign: "top",
                                overflow: "hidden",
                              }}
                              onClick={() => {
                                if (!isEditing) scheduleRowCopy(r.id);
                              }}
                            >
                              {isEditing ? (
                                <textarea
                                  autoFocus
                                  rows={1}
                                  value={val}
                                  onChange={(e) =>
                                    setCell(r.id, c.id, e.target.value)
                                  }
                                  onClick={(e) => e.stopPropagation()}
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onBlur={() => setEditCell(null)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Escape") {
                                      e.preventDefault();
                                      setEditCell(null);
                                    }
                                  }}
                                  title="Enter: new line · Escape: stop editing"
                                  style={{
                                    width: "100%",
                                    minWidth: 0,
                                    minHeight: 30,
                                    boxSizing: "border-box",
                                    padding: "6px 8px",
                                    borderRadius: 6,
                                    border: "1px solid var(--accent)",
                                    background: "var(--surface)",
                                    outline: "none",
                                    fontSize: 13,
                                    color: "var(--text)",
                                    resize: "none",
                                    fontFamily: "inherit",
                                    lineHeight: 1.35,
                                  }}
                                  aria-label={`Edit ${c.label}`}
                                />
                              ) : (
                                <div
                                  role="button"
                                  tabIndex={0}
                                  title="Click: copy row · Double-click: edit cell"
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      scheduleRowCopy(r.id);
                                    }
                                  }}
                                  onDoubleClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    cancelScheduledRowCopy();
                                    setEditCell({
                                      rowId: r.id,
                                      colId: c.id,
                                    });
                                  }}
                                  style={{
                                    minHeight: 30,
                                    padding: "6px 8px",
                                    borderRadius: 6,
                                    wordBreak: "break-word",
                                    overflowWrap: "anywhere",
                                    whiteSpace: "pre-wrap",
                                    tabSize: 4,
                                    cursor: "default",
                                    outline: "none",
                                    color: "var(--text)",
                                  }}
                                >
                                  {val || "\u00a0"}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              ) : (
                <SortableContext
                  items={rowItems}
                  strategy={verticalListSortingStrategy}
                >
                  <tbody>
                    {sortedRows.map((r) => (
                      <SortableRow
                        key={r.id}
                        id={r.id}
                        onContextMenuRow={openRowContextMenu}
                      >
                        {({ setActivatorNodeRef, listeners }) => (
                          <>
                            <td
                              ref={setActivatorNodeRef}
                              style={{
                                width: 28,
                                minWidth: 28,
                                padding: "4px 2px",
                                color: "var(--icon-muted)",
                                verticalAlign: "middle",
                                cursor: "grab",
                              }}
                              {...listeners}
                              title="Drag to reorder row"
                              onDoubleClick={(e) => e.stopPropagation()}
                            >
                              <GripVertical
                                size={14}
                                strokeWidth={1.5}
                                aria-hidden
                              />
                            </td>
                            {sortedCols.map((c) => {
                              const isEditing =
                                editCell?.rowId === r.id &&
                                editCell?.colId === c.id;
                              const val = r.cells[c.id] ?? "";
                              const cw = displayWidth(c);
                              return (
                                <td
                                  key={c.id}
                                  style={{
                                    width: cw,
                                    minWidth: cw,
                                    maxWidth: cw,
                                    boxSizing: "border-box",
                                    borderBottom: "1px solid var(--border)",
                                    padding: 4,
                                    verticalAlign: "top",
                                    overflow: "hidden",
                                  }}
                                  onClick={() => {
                                    if (!isEditing) scheduleRowCopy(r.id);
                                  }}
                                >
                                  {isEditing ? (
                                    <textarea
                                      autoFocus
                                      rows={1}
                                      value={val}
                                      onChange={(e) =>
                                        setCell(r.id, c.id, e.target.value)
                                      }
                                      onClick={(e) => e.stopPropagation()}
                                      onPointerDown={(e) => e.stopPropagation()}
                                      onBlur={() => setEditCell(null)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Escape") {
                                          e.preventDefault();
                                          setEditCell(null);
                                        }
                                      }}
                                      title="Enter: new line · Escape: stop editing"
                                      style={{
                                        width: "100%",
                                        minWidth: 0,
                                        minHeight: 30,
                                        boxSizing: "border-box",
                                        padding: "6px 8px",
                                        borderRadius: 6,
                                        border: "1px solid var(--accent)",
                                        background: "var(--surface)",
                                        outline: "none",
                                        fontSize: 13,
                                        color: "var(--text)",
                                        resize: "none",
                                        fontFamily: "inherit",
                                        lineHeight: 1.35,
                                      }}
                                      aria-label={`Edit ${c.label}`}
                                    />
                                  ) : (
                                    <div
                                      role="button"
                                      tabIndex={0}
                                      title="Click: copy row · Double-click: edit cell"
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") {
                                          e.preventDefault();
                                          scheduleRowCopy(r.id);
                                        }
                                      }}
                                      onDoubleClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        cancelScheduledRowCopy();
                                        setEditCell({
                                          rowId: r.id,
                                          colId: c.id,
                                        });
                                      }}
                                      style={{
                                        minHeight: 30,
                                        padding: "6px 8px",
                                        borderRadius: 6,
                                        wordBreak: "break-word",
                                        overflowWrap: "anywhere",
                                        whiteSpace: "pre-wrap",
                                        tabSize: 4,
                                        cursor: "default",
                                        outline: "none",
                                        color: "var(--text)",
                                      }}
                                    >
                                      {val || "\u00a0"}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </>
                        )}
                      </SortableRow>
                    ))}
                  </tbody>
                </SortableContext>
              )}
            </table>
          </div>
        </div>
      </DndContext>
      {listCtx != null
        ? createPortal(
            <div
              ref={listCtxMenuRef}
              className="context-menu"
              style={{
                position: "fixed",
                left: listCtx.x,
                top: listCtx.y,
                zIndex: LIST_CTX_MENU_Z,
                minWidth: 188,
                padding: 6,
                borderRadius: 10,
                background: "var(--surface)",
                border: "1px solid var(--border)",
                boxShadow: "var(--shadow-md)",
              }}
              role="menu"
            >
              {listCtx.kind === "col" ? (
                <button
                  type="button"
                  className="context-menu-item"
                  role="menuitem"
                  disabled={widget.columns.length <= 1}
                  title={
                    widget.columns.length <= 1
                      ? "At least one column is required"
                      : undefined
                  }
                  onClick={() => {
                    if (widget.columns.length <= 1) return;
                    deleteColumn(listCtx.colId);
                    setListCtx(null);
                  }}
                >
                  Delete column
                </button>
              ) : (
                <button
                  type="button"
                  className="context-menu-item"
                  role="menuitem"
                  onClick={() => {
                    deleteRow(listCtx.rowId);
                    setListCtx(null);
                  }}
                >
                  Delete row
                </button>
              )}
            </div>,
            document.body
          )
        : null}
    </WidgetChrome>
  );
}

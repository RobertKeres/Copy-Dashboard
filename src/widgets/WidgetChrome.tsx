import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Rnd } from "react-rnd";
import { Minus, Pencil, X } from "lucide-react";
import type { Widget } from "@/types/schema";
import { useDashboardActions, useStore } from "@/state/store";
import { LAYOUT_GRID_PX, snapScalar } from "@/utils/grid";

type Props = {
  widget: Widget;
  dashboardId: string;
  editing: boolean;
  onEditingChange: (v: boolean) => void;
  /** Extra row(s) above body (e.g. variable inputs) */
  headerExtra?: React.ReactNode;
  /** Extra controls in the header strip (e.g. clear image) */
  headerToolbarExtra?: React.ReactNode;
  children: React.ReactNode;
};

export const WidgetChrome = forwardRef<HTMLDivElement, Props>(function WidgetChrome(
  {
    widget,
    dashboardId,
    editing,
    onEditingChange,
    headerExtra,
    headerToolbarExtra,
    children,
  },
  ref
) {
  const { state } = useStore();
  const snap = state.ui.snapToGrid;
  const { updateWidget, removeWidget, bringForward } = useDashboardActions();
  const onMouseDown = useCallback(() => {
    bringForward(dashboardId, widget.id);
  }, [bringForward, dashboardId, widget.id]);

  const close = useCallback(() => {
    removeWidget(dashboardId, widget.id);
  }, [dashboardId, removeWidget, widget.id]);

  const minimize = useCallback(() => {
    updateWidget(dashboardId, widget.id, { minimized: true });
  }, [dashboardId, updateWidget, widget.id]);

  const [titleEditing, setTitleEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(widget.title);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!titleEditing) setTitleDraft(widget.title);
  }, [widget.id, widget.title, titleEditing]);

  useLayoutEffect(() => {
    if (!titleEditing) return;
    const el = titleInputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [titleEditing]);

  const commitTitle = useCallback(() => {
    const t = titleDraft.slice(0, 120).trim();
    updateWidget(dashboardId, widget.id, { title: t });
    setTitleEditing(false);
  }, [dashboardId, titleDraft, updateWidget, widget.id]);

  const cancelTitle = useCallback(() => {
    setTitleDraft(widget.title);
    setTitleEditing(false);
  }, [widget.title]);

  if (widget.minimized) return null;

  return (
    <Rnd
      className="widget-rnd"
      size={{ width: widget.width, height: widget.height }}
      position={{ x: widget.x, y: widget.y }}
      minWidth={120}
      minHeight={100}
      bounds="parent"
      dragHandleClassName="widget-drag-handle"
      {...(snap
        ? {
            dragGrid: [LAYOUT_GRID_PX, LAYOUT_GRID_PX] as [number, number],
            resizeGrid: [LAYOUT_GRID_PX, LAYOUT_GRID_PX] as [number, number],
          }
        : {})}
      enableResizing={{
        top: true,
        right: true,
        bottom: true,
        left: true,
        topRight: true,
        bottomRight: true,
        bottomLeft: true,
        topLeft: true,
      }}
      style={{ zIndex: widget.zIndex }}
      onDragStop={(_e, d) => {
        const x = snap ? snapScalar(d.x) : d.x;
        const y = snap ? snapScalar(d.y) : d.y;
        updateWidget(dashboardId, widget.id, { x, y });
      }}
      onResizeStop={(_e, _dir, refEl, _delta, pos) => {
        let width = parseFloat(refEl.style.width);
        let height = parseFloat(refEl.style.height);
        let x = pos.x;
        let y = pos.y;
        if (snap) {
          width = Math.max(120, snapScalar(width));
          height = Math.max(100, snapScalar(height));
          x = snapScalar(x);
          y = snapScalar(y);
        }
        updateWidget(dashboardId, widget.id, { width, height, x, y });
      }}
      onMouseDown={onMouseDown}
    >
      <div ref={ref} className="widget-shell">
        <div className="widget-drag-strip widget-drag-handle">
          <div className="widget-header-title-slot">
            {titleEditing ? (
              <input
                ref={titleInputRef}
                type="text"
                className="widget-header-title-input"
                value={titleDraft}
                maxLength={120}
                aria-label="Widget name"
                placeholder="Name"
                onChange={(e) => setTitleDraft(e.target.value)}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitTitle();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    cancelTitle();
                  }
                }}
              />
            ) : (
              <span
                className={
                  widget.title.trim()
                    ? "widget-header-title-text"
                    : "widget-header-title-text widget-header-title-text-empty"
                }
                title="Double-click to edit widget name"
                onDoubleClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setTitleEditing(true);
                }}
              >
                {widget.title.trim() || "\u00a0"}
              </span>
            )}
          </div>
          <div
            className="widget-controls"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {headerToolbarExtra}
            <button
              type="button"
              className="widget-control-btn icon-btn"
              title="Edit"
              aria-label="Edit widget"
              onClick={(e) => {
                e.stopPropagation();
                onEditingChange(!editing);
              }}
            >
              <Pencil size={15} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className="widget-control-btn icon-btn"
              title="Minimize"
              aria-label="Minimize widget"
              onClick={(e) => {
                e.stopPropagation();
                minimize();
              }}
            >
              <Minus size={15} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className="widget-control-btn icon-btn"
              title="Close"
              aria-label="Close widget"
              onClick={(e) => {
                e.stopPropagation();
                close();
              }}
            >
              <X size={15} strokeWidth={1.75} />
            </button>
          </div>
        </div>
        {headerExtra}
        <div className="widget-body">{children}</div>
      </div>
    </Rnd>
  );
});

import { useState } from "react";
import { List, Plus, X, Zap } from "lucide-react";
import type { Widget } from "@/types/schema";
import { useDashboardCanvasArea } from "@/context/DashboardCanvasAreaContext";
import { useStore, useDashboardActions, widgetSummaryLabel } from "@/state/store";

type Props = { onToast?: (msg: string) => void };

/** Dock: create widgets (left) and restore minimized widgets (right). */
export function BottomBar({ onToast }: Props) {
  const { activeDashboard } = useStore();
  const { addWidget, updateWidget, removeWidget } = useDashboardActions();
  const canvas = useDashboardCanvasArea();

  if (!activeDashboard) return null;

  const minimized = activeDashboard.widgets.filter((w) => w.minimized);

  return (
    <div
      className="bottom-bar-host"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 50,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          pointerEvents: "auto",
          display: "flex",
          alignItems: "center",
          gap: 16,
          padding: "8px 14px",
          marginBottom: 12,
          maxWidth: "min(96%, 920px)",
          width: "100%",
          borderRadius: 16,
          background: "var(--surface-elevated)",
          border: "1px solid var(--border)",
          boxShadow: "var(--shadow-md)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            className="icon-btn"
            title="New basic widget"
            aria-label="New basic widget"
            onClick={() => addWidget("basic", canvas)}
          >
            <Plus size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="New variable widget"
            aria-label="New variable widget"
            onClick={() => addWidget("variable", canvas)}
          >
            <Zap size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="New list widget"
            aria-label="New list widget"
            onClick={() => addWidget("list", canvas)}
          >
            <List size={18} strokeWidth={1.75} />
          </button>
        </div>
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            gap: 8,
            overflowX: "auto",
            minWidth: 0,
            paddingLeft: 12,
            marginLeft: 4,
            borderLeft: "1px solid var(--border)",
          }}
        >
          {minimized.length === 0 ? (
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Minimized widgets appear here
            </span>
          ) : (
            minimized.map((w) => (
              <MinimizedChip
                key={w.id}
                widget={w}
                onRestore={() =>
                  updateWidget(activeDashboard.id, w.id, { minimized: false })
                }
                onClose={() => {
                  removeWidget(activeDashboard.id, w.id);
                  onToast?.("Widget removed");
                }}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function MinimizedChip({
  widget: w,
  onRestore,
  onClose,
}: {
  widget: Widget;
  onRestore: () => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      style={{ position: "relative" }}
    >
      {open && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: "100%",
            transform: "translateX(-50%)",
            marginBottom: 8,
            zIndex: 200,
            minWidth: 200,
            maxWidth: 280,
            padding: 12,
            borderRadius: 12,
            background: "var(--surface)",
            border: "1px solid var(--border)",
            boxShadow: "var(--shadow-md)",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: 12,
              lineHeight: 1.4,
              color: "var(--text-muted)",
              maxHeight: 120,
              overflow: "auto",
            }}
          >
            {widgetSummaryLabel(w, 120)}
          </p>
          <button
            type="button"
            className="icon-btn"
            title="Close widget"
            aria-label="Close widget"
            style={{
              marginTop: 10,
              width: "100%",
              justifyContent: "center",
              gap: 6,
              display: "flex",
              alignItems: "center",
            }}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          >
            <X size={14} strokeWidth={1.75} />
            <span style={{ fontSize: 12 }}>Close</span>
          </button>
        </div>
      )}
      <button
        type="button"
        className="bottom-chip"
        title="Restore widget"
        aria-label="Restore widget"
        onClick={onRestore}
        style={{
          maxWidth: 140,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          padding: "6px 12px",
          borderRadius: 10,
          background: "var(--hover-bg)",
          border: "1px solid var(--border)",
          fontSize: 12,
          color: "var(--text)",
        }}
      >
        {widgetSummaryLabel(w, 24)}
      </button>
    </div>
  );
}

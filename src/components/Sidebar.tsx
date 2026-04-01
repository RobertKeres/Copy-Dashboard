import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
} from "react";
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
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { EmojiClickData, Theme } from "emoji-picker-react";

const EmojiPicker = lazy(() => import("emoji-picker-react"));
import { GripVertical, Plus, Smile } from "lucide-react";
import type { Dashboard } from "@/types/schema";
import { useStore, useDashboardActions } from "@/state/store";

function SortableDashItem({
  id,
  children,
}: {
  id: string;
  children: (handle: {
    setActivatorNodeRef: (el: HTMLElement | null) => void;
    listeners: HTMLAttributes<HTMLElement>;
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
  } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      {children({
        setActivatorNodeRef,
        listeners: { ...(listeners ?? {}) },
      })}
    </div>
  );
}

type EmojiPickerState = {
  dashId: string;
  top: number;
  left: number;
} | null;

function DashboardRow({
  d,
  isActive,
  renamingId,
  renameDraft,
  setRenameDraft,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onOpenEmojiPicker,
  setActive,
  onContextMenu,
}: {
  d: Dashboard;
  isActive: boolean;
  renamingId: string | null;
  renameDraft: string;
  setRenameDraft: (s: string) => void;
  onStartRename: () => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onOpenEmojiPicker: (e: React.MouseEvent<HTMLElement>) => void;
  setActive: (id: string) => void;
  onContextMenu: (e: React.MouseEvent) => void;
}) {
  const renameInputRef = useRef<HTMLInputElement>(null);
  const isRenaming = renamingId === d.id;

  useLayoutEffect(() => {
    if (!isRenaming) return;
    const el = renameInputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [isRenaming]);

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        alignItems: "center",
        gap: 8,
        minWidth: 0,
        padding: "8px 10px",
        borderRadius: 10,
        background: isActive ? "var(--hover-bg)" : "transparent",
        border: "1px solid transparent",
      }}
      onContextMenu={onContextMenu}
    >
        <button
          type="button"
          className="icon-btn dash-emoji-trigger"
          title="Choose emoji"
          aria-label="Choose emoji"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onOpenEmojiPicker(e);
          }}
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            width: 36,
            height: 36,
            flexShrink: 0,
            borderRadius: 8,
            fontSize: 20,
            lineHeight: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {d.emoji ? (
            <span style={{ lineHeight: 1 }} aria-hidden>
              {d.emoji}
            </span>
          ) : (
            <Smile size={20} strokeWidth={1.5} style={{ color: "var(--icon-muted)" }} />
          )}
        </button>
        {isRenaming ? (
          <input
            ref={renameInputRef}
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onBlur={() => onCommitRename()}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onCommitRename();
              }
              if (e.key === "Escape") {
                e.preventDefault();
                onCancelRename();
              }
            }}
            className="dash-rename-input"
            aria-label="Dashboard name"
            style={{
              flex: 1,
              minWidth: 0,
              padding: "6px 8px",
              borderRadius: 8,
              border: "1px solid var(--accent)",
              background: "var(--surface)",
              fontSize: 14,
              color: "var(--text)",
            }}
          />
        ) : (
          <button
            type="button"
            title={d.label || "Dashboard"}
            aria-label={`Dashboard ${d.label || "unnamed"}`}
            onClick={() => setActive(d.id)}
            onDoubleClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onStartRename();
            }}
            style={{
              flex: 1,
              minWidth: 0,
              textAlign: "left",
              padding: "4px 0",
              fontSize: 14,
              color: "var(--text)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            <span>{d.label || (d.emoji ? "" : "Untitled")}</span>
          </button>
        )}
    </div>
  );
}

export function Sidebar() {
  const { state } = useStore();
  const {
    setActive,
    addDashboard,
    removeDashboard,
    updateDashboard,
    reorderDashboards,
    sortDashboardsAZ,
  } = useDashboardActions();
  const [ctx, setCtx] = useState<{
    kind: "dash" | "empty";
    x: number;
    y: number;
    dashId?: string;
  } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [emojiPicker, setEmojiPicker] = useState<EmojiPickerState>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const collapsed = state.ui.sidebarCollapsed;
  const items = state.dashboards.map((d) => d.id);

  const pickerTheme = (
    state.ui.themeId === "dark" ? "dark" : "light"
  ) as Theme;

  const onDragEnd = useCallback(
    (e: DragEndEvent) => {
      const { active, over } = e;
      if (!over || active.id === over.id) return;
      const order = state.dashboards.map((d) => d.id);
      const i = order.indexOf(String(active.id));
      const j = order.indexOf(String(over.id));
      if (i < 0 || j < 0) return;
      const next = [...order];
      next.splice(i, 1);
      next.splice(j, 0, String(active.id));
      reorderDashboards(next);
    },
    [reorderDashboards, state.dashboards]
  );

  const closeMenu = () => setCtx(null);

  const openEmojiPicker = useCallback(
    (dashId: string, e: React.MouseEvent<HTMLElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const w = 288;
      let left = rect.left;
      const top = rect.bottom + 6;
      if (left + w > window.innerWidth - 8) {
        left = Math.max(8, window.innerWidth - w - 8);
      }
      setEmojiPicker({ dashId, top, left });
    },
    []
  );

  const closeEmojiPicker = useCallback(() => setEmojiPicker(null), []);

  useEffect(() => {
    if (!emojiPicker) return;
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (
        el.closest(".sidebar-emoji-picker-wrap") ||
        el.closest(".dash-emoji-trigger")
      ) {
        return;
      }
      closeEmojiPicker();
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [emojiPicker, closeEmojiPicker]);

  const startRename = useCallback((dashId: string) => {
    const d = state.dashboards.find((x) => x.id === dashId);
    setRenamingId(dashId);
    setRenameDraft(d?.label ?? "");
  }, [state.dashboards]);

  const commitRename = useCallback(() => {
    if (!renamingId) return;
    const dash = state.dashboards.find((x) => x.id === renamingId);
    const trimmed = renameDraft.trim();
    const hasEmoji = Boolean(dash?.emoji);
    const label = !trimmed && !hasEmoji ? "Dashboard" : trimmed;
    updateDashboard(renamingId, { label });
    setRenamingId(null);
  }, [renameDraft, renamingId, state.dashboards, updateDashboard]);

  const cancelRename = useCallback(() => {
    setRenamingId(null);
  }, []);

  const onEmojiSelect = useCallback(
    (dashId: string, data: EmojiClickData) => {
      updateDashboard(dashId, { emoji: data.emoji });
      closeEmojiPicker();
    },
    [closeEmojiPicker, updateDashboard]
  );

  return (
    <>
      <aside
        className="app-sidebar"
        style={{
          width: collapsed ? 0 : "var(--sidebar-width)",
          minWidth: collapsed ? 0 : "var(--sidebar-width)",
          borderRight: collapsed ? "none" : "1px solid var(--border)",
          background: "var(--surface-elevated)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          display: "flex",
          flexDirection: "column",
          transition: "width 0.28s ease, min-width 0.28s ease",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
          }}
        >
          <div
            style={{
              flex: 1,
              overflow: "auto",
              padding: "10px 10px 8px",
              minHeight: 0,
            }}
            onContextMenu={(e) => {
              if ((e.target as HTMLElement).closest(".dash-item")) return;
              e.preventDefault();
              setCtx({ kind: "empty", x: e.clientX, y: e.clientY });
            }}
          >
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={onDragEnd}
            >
              <SortableContext items={items} strategy={verticalListSortingStrategy}>
                {state.dashboards.map((d) => (
                  <SortableDashItem key={d.id} id={d.id}>
                    {({ setActivatorNodeRef, listeners }) => (
                      <div
                        className="dash-item"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          marginBottom: 6,
                        }}
                      >
                        <button
                          type="button"
                          ref={setActivatorNodeRef}
                          {...listeners}
                          className="icon-btn"
                          title="Drag to reorder"
                          aria-label="Drag to reorder"
                          style={{ width: 28, height: 36, flexShrink: 0 }}
                        >
                          <GripVertical size={14} strokeWidth={1.5} />
                        </button>
                        <DashboardRow
                          d={d}
                          isActive={d.id === state.activeDashboardId}
                          renamingId={renamingId}
                          renameDraft={renameDraft}
                          setRenameDraft={setRenameDraft}
                          onStartRename={() => startRename(d.id)}
                          onCommitRename={commitRename}
                          onCancelRename={cancelRename}
                          onOpenEmojiPicker={(e) => openEmojiPicker(d.id, e)}
                          setActive={setActive}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setCtx({
                              kind: "dash",
                              x: e.clientX,
                              y: e.clientY,
                              dashId: d.id,
                            });
                          }}
                        />
                      </div>
                    )}
                  </SortableDashItem>
                ))}
              </SortableContext>
            </DndContext>
          </div>
          <div
            style={{
              flexShrink: 0,
              padding: "10px 12px 14px",
              borderTop: "1px solid var(--border)",
              background: "var(--surface-elevated)",
            }}
          >
            <button
              type="button"
              className="icon-btn"
              title="Create new dashboard"
              aria-label="Create new dashboard"
              onClick={() => addDashboard()}
              style={{
                width: "100%",
                height: 40,
                borderRadius: 10,
                justifyContent: "center",
                gap: 8,
                display: "flex",
                alignItems: "center",
              }}
            >
              <Plus size={20} strokeWidth={1.75} />
              <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
                New dashboard
              </span>
            </button>
          </div>
        </div>
      </aside>
      {emojiPicker && (
        <>
          <div
            style={{ position: "fixed", inset: 0, zIndex: 99990 }}
            aria-hidden
            onClick={closeEmojiPicker}
          />
          <div
            className="sidebar-emoji-picker-wrap"
            style={{
              position: "fixed",
              top: emojiPicker.top,
              left: emojiPicker.left,
              zIndex: 99991,
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "var(--shadow-md)",
              border: "1px solid var(--border)",
            }}
          >
            <Suspense fallback={null}>
              <EmojiPicker
                width={288}
                height={360}
                theme={pickerTheme}
                previewConfig={{ showPreview: false }}
                skinTonesDisabled
                searchPlaceholder="Search emoji"
                onEmojiClick={(data) => onEmojiSelect(emojiPicker.dashId, data)}
              />
            </Suspense>
          </div>
        </>
      )}
      {ctx && (
        <div
          className="context-menu"
          style={{
            position: "fixed",
            left: ctx.x,
            top: ctx.y,
            zIndex: 99999,
            minWidth: 200,
            padding: 6,
            borderRadius: 10,
            background: "var(--surface)",
            border: "1px solid var(--border)",
            boxShadow: "var(--shadow-md)",
          }}
          role="menu"
        >
          {ctx.kind === "dash" && ctx.dashId && (
            <>
              <button
                type="button"
                className="context-menu-item"
                role="menuitem"
                onClick={() => {
                  startRename(ctx.dashId!);
                  closeMenu();
                }}
              >
                Rename
              </button>
              <button
                type="button"
                className="context-menu-item"
                role="menuitem"
                onClick={() => {
                  if (
                    window.confirm(
                      "Delete this dashboard and all its widgets?"
                    )
                  )
                    removeDashboard(ctx.dashId!);
                  closeMenu();
                }}
              >
                Delete
              </button>
            </>
          )}
          {ctx.kind === "empty" && (
            <>
              <button
                type="button"
                className="context-menu-item"
                role="menuitem"
                onClick={() => {
                  sortDashboardsAZ();
                  closeMenu();
                }}
              >
                Sort dashboards A–Z
              </button>
            </>
          )}
        </div>
      )}
      {ctx && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 99998 }}
          aria-hidden
          onClick={closeMenu}
        />
      )}
    </>
  );
}

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Menu, PanelLeftOpen, Settings } from "lucide-react";
import { useStore, useDashboardActions } from "@/state/store";
import { DashboardCanvasAreaProvider } from "@/context/DashboardCanvasAreaContext";
import { Sidebar } from "./Sidebar";
import { DashboardCanvas } from "./DashboardCanvas";
import { BottomBar } from "./BottomBar";
import { SettingsView } from "@/views/SettingsView";
import { Toast } from "./Toast";

export function AppShell() {
  const { state } = useStore();
  const { setUI, updateDashboard } = useDashboardActions();
  const [view, setView] = useState<"dashboard" | "settings">("dashboard");
  const [toast, setToast] = useState<string | null>(null);
  const [headerTitleEditing, setHeaderTitleEditing] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState("");
  const headerTitleInputRef = useRef<HTMLInputElement>(null);

  const activeDash = state.dashboards.find(
    (d) => d.id === state.activeDashboardId
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", state.ui.themeId);
  }, [state.ui.themeId]);

  useEffect(() => {
    if (view !== "dashboard") setHeaderTitleEditing(false);
  }, [view]);

  useEffect(() => {
    setHeaderTitleEditing(false);
  }, [state.activeDashboardId]);

  const commitHeaderTitleRename = useCallback(() => {
    if (!headerTitleEditing || !activeDash) return;
    const trimmed = headerTitleDraft.trim();
    const hasEmoji = Boolean(activeDash.emoji);
    const label = !trimmed && !hasEmoji ? "Dashboard" : trimmed;
    updateDashboard(activeDash.id, { label });
    setHeaderTitleEditing(false);
  }, [activeDash, headerTitleDraft, headerTitleEditing, updateDashboard]);

  const cancelHeaderTitleRename = useCallback(() => {
    setHeaderTitleEditing(false);
  }, []);

  useLayoutEffect(() => {
    if (!headerTitleEditing) return;
    const el = headerTitleInputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, [headerTitleEditing]);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="app-main">
        <header className="top-bar">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {state.ui.sidebarCollapsed ? (
              <button
                type="button"
                className="icon-btn"
                title="Open sidebar"
                aria-label="Open sidebar"
                onClick={() => setUI({ sidebarCollapsed: false })}
              >
                <PanelLeftOpen size={18} strokeWidth={1.75} />
              </button>
            ) : (
              <button
                type="button"
                className="icon-btn"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                onClick={() => setUI({ sidebarCollapsed: true })}
              >
                <Menu size={18} strokeWidth={1.75} />
              </button>
            )}
            <div
              style={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                alignItems: "center",
              }}
            >
              {view === "settings" ? (
                <span
                  style={{ fontSize: 15, fontWeight: 500, color: "var(--text-muted)" }}
                >
                  Settings
                </span>
              ) : headerTitleEditing && activeDash ? (
                <input
                  ref={headerTitleInputRef}
                  type="text"
                  value={headerTitleDraft}
                  onChange={(e) => setHeaderTitleDraft(e.target.value)}
                  onBlur={() => commitHeaderTitleRename()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitHeaderTitleRename();
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      cancelHeaderTitleRename();
                    }
                  }}
                  className="dash-rename-input"
                  aria-label="Dashboard name"
                  style={{
                    width: "100%",
                    maxWidth: 320,
                    padding: "4px 8px",
                    borderRadius: 8,
                    border: "1px solid var(--accent)",
                    background: "var(--surface)",
                    fontSize: 15,
                    fontWeight: 500,
                    color: "var(--text)",
                  }}
                />
              ) : (
                <button
                  type="button"
                  title="Double-click to rename"
                  aria-label={`Dashboard ${activeDash?.label || (activeDash?.emoji ? "unnamed" : "Dashboard")}`}
                  onDoubleClick={(e) => {
                    e.preventDefault();
                    if (!activeDash) return;
                    setHeaderTitleDraft(activeDash.label ?? "");
                    setHeaderTitleEditing(true);
                  }}
                  style={{
                    font: "inherit",
                    fontSize: 15,
                    fontWeight: 500,
                    color: "var(--text-muted)",
                    background: "none",
                    border: "none",
                    padding: 0,
                    minWidth: 0,
                    width: "100%",
                    cursor: "default",
                    textAlign: "left",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {activeDash
                    ? activeDash.label || (activeDash.emoji ? "" : "Untitled")
                    : "Dashboard"}
                </button>
              )}
            </div>
          </div>
          {view === "settings" ? null : (
            <button
              type="button"
              className="icon-btn"
              title="Open settings"
              aria-label="Open settings"
              onClick={() => setView("settings")}
            >
              <Settings size={18} strokeWidth={1.75} />
            </button>
          )}
        </header>
        <div className="app-canvas-wrap">
          {view === "dashboard" ? (
            <DashboardCanvasAreaProvider>
              <DashboardCanvas onToast={setToast} />
              <BottomBar onToast={setToast} />
            </DashboardCanvasAreaProvider>
          ) : (
            <SettingsView onBack={() => setView("dashboard")} />
          )}
        </div>
      </main>
      <Toast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}

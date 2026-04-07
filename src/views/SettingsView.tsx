import { useCallback, useRef } from "react";
import {
  THEME_IDS,
  LIST_DELIMITERS,
  type ListRowDelimiter,
  parseAppState,
  createInitialState,
  dashboardSchema,
  migrateDashboardWidgetsRaw,
} from "@/types/schema";
import { STORAGE_KEY, useStore, useDashboardActions } from "@/state/store";
import { newId } from "@/utils/id";

export function SettingsView({ onBack }: { onBack: () => void }) {
  const { state } = useStore();
  const { setUI, replaceState, importDashboard } = useDashboardActions();
  const singleInput = useRef<HTMLInputElement>(null);
  const allInput = useRef<HTMLInputElement>(null);

  const download = useCallback((name: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }, []);

  const exportCurrentDashboard = useCallback(() => {
    const d = state.dashboards.find((x) => x.id === state.activeDashboardId);
    if (!d) return;
    download(`dashboard-${d.label.replace(/\s+/g, "-")}.json`, d);
  }, [download, state.activeDashboardId, state.dashboards]);

  const exportAll = useCallback(() => {
    download("copy-dashboard-all.json", state);
  }, [download, state]);

  const onImportSingle = useCallback(
    (file: File, mode: "add" | "replace") => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as unknown;
          const migrated = migrateDashboardWidgetsRaw(parsed);
          const parsedDash = dashboardSchema.safeParse(migrated);
          if (!parsedDash.success) {
            alert("Invalid dashboard file");
            return;
          }
          const dash = parsedDash.data;
          if (mode === "replace") {
            const ok = window.confirm(
              "Replace the current dashboard with this file?"
            );
            if (!ok) return;
            importDashboard(dash, "replace", state.activeDashboardId);
          } else {
            importDashboard(dash, "add");
          }
        } catch {
          alert("Could not read file");
        }
      };
      reader.readAsText(file);
    },
    [importDashboard, state.activeDashboardId]
  );

  const onImportAll = useCallback(
    (file: File, replace: boolean) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = parseAppState(JSON.parse(String(reader.result)));
          if (!parsed) {
            alert("Invalid full export file");
            return;
          }
          if (replace) {
            const ok = window.confirm(
              "Replace every dashboard with this file? This cannot be undone."
            );
            if (!ok) return;
            replaceState(parsed);
          } else {
            const imported = parsed.dashboards.map((d) => ({
              ...d,
              id: newId(),
            }));
            replaceState({
              ...state,
              dashboards: [...state.dashboards, ...imported],
            });
          }
        } catch {
          alert("Could not read file");
        }
      };
      reader.readAsText(file);
    },
    [replaceState, state.dashboards]
  );

  return (
    <div
      style={{
        flex: 1,
        overflow: "auto",
        padding: "24px 32px 100px",
        maxWidth: 720,
      }}
    >
      <button
        type="button"
        className="icon-btn"
        title="Back to dashboard"
        aria-label="Back to dashboard"
        onClick={onBack}
        style={{ marginBottom: 20 }}
      >
        ← Back
      </button>
      <h1
        style={{
          fontSize: 28,
          fontWeight: 600,
          letterSpacing: "-0.02em",
          margin: "0 0 8px",
        }}
      >
        Settings
      </h1>
      <p style={{ color: "var(--text-muted)", margin: "0 0 32px", fontSize: 14 }}>
        Themes, layout, import/export, and list copy behavior.
      </p>

      <section style={{ marginBottom: 36 }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 12px" }}>
          Theme
        </h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {THEME_IDS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setUI({ themeId: t })}
              title={t}
              style={{
                padding: "10px 16px",
                borderRadius: 12,
                border:
                  state.ui.themeId === t
                    ? "2px solid var(--accent)"
                    : "1px solid var(--border)",
                background:
                  state.ui.themeId === t ? "var(--hover-bg)" : "var(--surface)",
                fontSize: 13,
                textTransform: "capitalize",
                color: "var(--text)",
              }}
            >
              {t.replace(/-/g, " ")}
            </button>
          ))}
        </div>
      </section>

      <section style={{ marginBottom: 36 }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 12px" }}>
          Layout
        </h2>
        <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "0 0 12px" }}>
          When enabled, widgets snap to a 16px grid while dragging and resizing.
        </p>
        <button
          type="button"
          onClick={() => setUI({ snapToGrid: !state.ui.snapToGrid })}
          style={{
            padding: "10px 18px",
            borderRadius: 12,
            border: "1px solid var(--border)",
            background: state.ui.snapToGrid ? "var(--hover-bg)" : "transparent",
            fontSize: 13,
            color: "var(--text)",
          }}
        >
          Snap to grid: {state.ui.snapToGrid ? "On" : "Off"}
        </button>
      </section>

      <section style={{ marginBottom: 36 }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 12px" }}>
          List row copy
        </h2>
        <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "0 0 12px" }}>
          When a row is copied, enabled columns are joined using this delimiter.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          {LIST_DELIMITERS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setUI({ listRowDelimiter: d as ListRowDelimiter })}
              style={{
                padding: "8px 14px",
                borderRadius: 10,
                border: "1px solid var(--border)",
                background:
                  state.ui.listRowDelimiter === d
                    ? "var(--hover-bg)"
                    : "transparent",
                fontSize: 13,
              }}
            >
              {d}
            </button>
          ))}
        </div>
        {state.ui.listRowDelimiter === "custom" && (
          <input
            type="text"
            value={state.ui.customDelimiter}
            onChange={(e) => setUI({ customDelimiter: e.target.value })}
            placeholder="Custom delimiter"
            title="Custom delimiter string"
            style={{
              width: "100%",
              maxWidth: 360,
              padding: "10px 12px",
              borderRadius: 10,
              border: "1px solid var(--border)",
              background: "var(--surface)",
            }}
          />
        )}
      </section>

      <section style={{ marginBottom: 36 }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 12px" }}>
          Import / export
        </h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "0 0 8px" }}>
              Current dashboard
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button
                type="button"
                className="settings-action-btn"
                onClick={exportCurrentDashboard}
              >
                Export dashboard
              </button>
              <button
                type="button"
                className="settings-action-btn"
                onClick={() => {
                  const el = singleInput.current;
                  if (el) {
                    delete el.dataset.mode;
                    el.click();
                  }
                }}
              >
                Import (add new)
              </button>
              <button
                type="button"
                className="settings-action-btn"
                onClick={() => {
                  const el = singleInput.current;
                  if (el) {
                    el.dataset.mode = "replace";
                    el.click();
                  }
                }}
              >
                Import (replace current)
              </button>
              <input
                ref={singleInput}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  const mode =
                    (e.target.dataset.mode as "replace" | undefined) || "add";
                  e.target.value = "";
                  delete e.target.dataset.mode;
                  if (f) onImportSingle(f, mode === "replace" ? "replace" : "add");
                }}
              />
            </div>
          </div>
          <div>
            <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "0 0 8px" }}>
              All dashboards
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button
                type="button"
                className="settings-action-btn"
                onClick={exportAll}
              >
                Export everything
              </button>
              <button
                type="button"
                className="settings-action-btn"
                onClick={() => {
                  const el = allInput.current;
                  if (el) {
                    el.dataset.mode = "merge";
                    el.click();
                  }
                }}
              >
                Import merge
              </button>
              <button
                type="button"
                className="settings-action-btn"
                onClick={() => {
                  const el = allInput.current;
                  if (el) {
                    el.dataset.mode = "replace";
                    el.click();
                  }
                }}
              >
                Import replace all
              </button>
              <input
                ref={allInput}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  const mode = e.target.dataset.mode;
                  e.target.value = "";
                  delete e.target.dataset.mode;
                  if (f)
                    onImportAll(f, mode === "replace");
                }}
              />
            </div>
          </div>
          <button
            type="button"
            className="settings-action-btn"
            title="Reset app data"
            onClick={() => {
              if (window.confirm("Reset all local data?")) {
                localStorage.removeItem(STORAGE_KEY);
                replaceState(createInitialState());
              }
            }}
          >
            Reset local data
          </button>
        </div>
      </section>
    </div>
  );
}

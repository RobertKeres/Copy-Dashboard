import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import {
  type AppState,
  type AppUI,
  type Dashboard,
  type Widget,
  type BasicWidget,
  type VariableWidget,
  createInitialState,
  createDefaultDashboard,
  createBasicWidget,
  createVariableWidget,
  createListWidget,
  parseAppState,
} from "@/types/schema";
import { newId } from "@/utils/id";
import {
  centerWidgetInCanvas,
  type CanvasAreaSize,
} from "@/utils/widgetPlacement";

export const STORAGE_KEY = "copyDashboard.v1";

type Action =
  | { type: "HYDRATE"; payload: AppState }
  | { type: "SET_UI"; payload: Partial<AppUI> }
  | { type: "SET_ACTIVE"; dashboardId: string }
  | { type: "ADD_DASHBOARD"; dashboard: Dashboard }
  | { type: "REMOVE_DASHBOARD"; id: string }
  | {
      type: "UPDATE_DASHBOARD";
      id: string;
      patch: Partial<Pick<Dashboard, "label" | "emoji">>;
    }
  | { type: "REORDER_DASHBOARDS"; orderedIds: string[] }
  | { type: "SORT_DASHBOARDS_AZ" }
  | { type: "ADD_WIDGET"; dashboardId: string; widget: Widget }
  | {
      type: "UPDATE_WIDGET";
      dashboardId: string;
      widgetId: string;
      patch: Partial<Widget> | ((w: Widget) => Widget);
    }
  | { type: "REMOVE_WIDGET"; dashboardId: string; widgetId: string }
  | { type: "BRING_FORWARD"; dashboardId: string; widgetId: string }
  | { type: "REPLACE_STATE"; state: AppState }
  | { type: "IMPORT_DASHBOARD"; dashboard: Dashboard; mode: "add" | "replace"; replaceId?: string };

function sortDashboardsByOrder(state: AppState, orderedIds: string[]): AppState {
  const map = new Map(state.dashboards.map((d) => [d.id, d]));
  const next = orderedIds.map((id) => map.get(id)).filter(Boolean) as Dashboard[];
  const rest = state.dashboards.filter((d) => !orderedIds.includes(d.id));
  return { ...state, dashboards: [...next, ...rest] };
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "HYDRATE":
      return action.payload;
    case "SET_UI":
      return { ...state, ui: { ...state.ui, ...action.payload } };
    case "SET_ACTIVE":
      return { ...state, activeDashboardId: action.dashboardId };
    case "ADD_DASHBOARD":
      return {
        ...state,
        dashboards: [...state.dashboards, action.dashboard],
        activeDashboardId: action.dashboard.id,
      };
    case "REMOVE_DASHBOARD": {
      const dashboards = state.dashboards.filter((d) => d.id !== action.id);
      let active = state.activeDashboardId;
      if (active === action.id) {
        active = dashboards[0]?.id ?? "";
      }
      return { ...state, dashboards, activeDashboardId: active };
    }
    case "UPDATE_DASHBOARD":
      return {
        ...state,
        dashboards: state.dashboards.map((d) =>
          d.id === action.id ? { ...d, ...action.patch } : d
        ),
      };
    case "REORDER_DASHBOARDS":
      return sortDashboardsByOrder(state, action.orderedIds);
    case "SORT_DASHBOARDS_AZ":
      return {
        ...state,
        dashboards: [...state.dashboards].sort((a, b) =>
          a.label.localeCompare(b.label, undefined, { sensitivity: "base" })
        ),
      };
    case "ADD_WIDGET":
      return {
        ...state,
        dashboards: state.dashboards.map((d) =>
          d.id === action.dashboardId
            ? { ...d, widgets: [...d.widgets, action.widget] }
            : d
        ),
      };
    case "UPDATE_WIDGET": {
      return {
        ...state,
        dashboards: state.dashboards.map((d) => {
          if (d.id !== action.dashboardId) return d;
          const widgets = d.widgets.map((w) => {
            if (w.id !== action.widgetId) return w;
            if (typeof action.patch === "function") {
              return action.patch(w);
            }
            return { ...w, ...action.patch } as Widget;
          });
          return { ...d, widgets };
        }),
      };
    }
    case "REMOVE_WIDGET":
      return {
        ...state,
        dashboards: state.dashboards.map((d) =>
          d.id === action.dashboardId
            ? { ...d, widgets: d.widgets.filter((w) => w.id !== action.widgetId) }
            : d
        ),
      };
    case "BRING_FORWARD": {
      const dash = state.dashboards.find((d) => d.id === action.dashboardId);
      if (!dash) return state;
      const maxZ = dash.widgets.reduce((m, w) => Math.max(m, w.zIndex), 0);
      return {
        ...state,
        dashboards: state.dashboards.map((d) =>
          d.id === action.dashboardId
            ? {
                ...d,
                widgets: d.widgets.map((w) =>
                  w.id === action.widgetId ? { ...w, zIndex: maxZ + 1 } : w
                ),
              }
            : d
        ),
      };
    }
    case "REPLACE_STATE":
      return action.state;
    case "IMPORT_DASHBOARD": {
      if (action.mode === "add") {
        const dash = { ...action.dashboard, id: newId() };
        return {
          ...state,
          dashboards: [...state.dashboards, dash],
          activeDashboardId: dash.id,
        };
      }
      const rid = action.replaceId;
      if (!rid) return state;
      const kept = { ...action.dashboard, id: rid };
      return {
        ...state,
        dashboards: state.dashboards.map((d) => (d.id === rid ? kept : d)),
        activeDashboardId: rid,
      };
    }
    default:
      return state;
  }
}

function loadFromStorage(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as unknown;
    const valid = parseAppState(parsed);
    return valid ?? createInitialState();
  } catch {
    return createInitialState();
  }
}

type StoreValue = {
  state: AppState;
  dispatch: (a: Action) => void;
  activeDashboard: Dashboard | undefined;
};

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, 0, () => loadFromStorage());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* quota */
    }
  }, [state]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || e.newValue == null) return;
      try {
        const parsed = parseAppState(JSON.parse(e.newValue));
        if (parsed) dispatch({ type: "HYDRATE", payload: parsed });
      } catch {
        /* */
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const activeDashboard = useMemo(
    () => state.dashboards.find((d) => d.id === state.activeDashboardId),
    [state.dashboards, state.activeDashboardId]
  );

  const value = useMemo(
    () => ({ state, dispatch, activeDashboard }),
    [state, activeDashboard]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore outside provider");
  return ctx;
}

export function useDashboardActions() {
  const { dispatch, state } = useStore();
  return {
    setUI: useCallback(
      (payload: Partial<AppUI>) => dispatch({ type: "SET_UI", payload }),
      [dispatch]
    ),
    setActive: useCallback(
      (dashboardId: string) => dispatch({ type: "SET_ACTIVE", dashboardId }),
      [dispatch]
    ),
    addDashboard: useCallback(() => {
      const id = newId();
      dispatch({
        type: "ADD_DASHBOARD",
        dashboard: createDefaultDashboard(id),
      });
    }, [dispatch]),
    removeDashboard: useCallback(
      (id: string) => dispatch({ type: "REMOVE_DASHBOARD", id }),
      [dispatch]
    ),
    updateDashboard: useCallback(
      (id: string, patch: Partial<Pick<Dashboard, "label" | "emoji">>) =>
        dispatch({ type: "UPDATE_DASHBOARD", id, patch }),
      [dispatch]
    ),
    reorderDashboards: useCallback(
      (orderedIds: string[]) =>
        dispatch({ type: "REORDER_DASHBOARDS", orderedIds }),
      [dispatch]
    ),
    sortDashboardsAZ: useCallback(
      () => dispatch({ type: "SORT_DASHBOARDS_AZ" }),
      [dispatch]
    ),
    addWidget: useCallback(
      (kind: "basic" | "variable" | "list", canvas?: CanvasAreaSize) => {
        const dashId = state.activeDashboardId;
        if (!dashId) return;
        const wid = newId();
        let w: Widget;
        if (kind === "basic") w = createBasicWidget(wid);
        else if (kind === "variable") w = createVariableWidget(wid);
        else w = createListWidget(wid);
        const dash = state.dashboards.find((d) => d.id === dashId);
        const maxZ = dash?.widgets.reduce((m, x) => Math.max(m, x.zIndex), 0) ?? 0;
        w = { ...w, zIndex: maxZ + 1 };
        if (
          canvas &&
          canvas.width > 0 &&
          canvas.height > 0
        ) {
          const pos = centerWidgetInCanvas(
            canvas.width,
            canvas.height,
            w.width,
            w.height
          );
          w = { ...w, x: pos.x, y: pos.y };
        }
        dispatch({ type: "ADD_WIDGET", dashboardId: dashId, widget: w });
      },
      [dispatch, state.activeDashboardId, state.dashboards]
    ),
    pasteBasicWidget: useCallback(
      (
        canvas: CanvasAreaSize | undefined,
        payload: { text?: string; imageDataUrl?: string }
      ) => {
        const dashId = state.activeDashboardId;
        if (!dashId) return;
        const hasImg = Boolean(payload.imageDataUrl);
        const hasText =
          payload.text !== undefined && payload.text.length > 0;
        if (!hasImg && !hasText) return;
        const wid = newId();
        let w: Widget = createBasicWidget(wid);
        if (hasImg) {
          w = {
            ...w,
            text: hasText ? payload.text! : "",
            imageDataUrl: payload.imageDataUrl,
            width: 320,
            height: 260,
          };
        } else {
          w = { ...w, text: payload.text! };
        }
        const dash = state.dashboards.find((d) => d.id === dashId);
        const maxZ =
          dash?.widgets.reduce((m, x) => Math.max(m, x.zIndex), 0) ?? 0;
        w = { ...w, zIndex: maxZ + 1 };
        if (canvas && canvas.width > 0 && canvas.height > 0) {
          const pos = centerWidgetInCanvas(
            canvas.width,
            canvas.height,
            w.width,
            w.height
          );
          w = { ...w, ...pos };
        }
        dispatch({ type: "ADD_WIDGET", dashboardId: dashId, widget: w });
      },
      [dispatch, state.activeDashboardId, state.dashboards]
    ),
    updateWidget: useCallback(
      (
        dashboardId: string,
        widgetId: string,
        patch: Partial<Widget> | ((w: Widget) => Widget)
      ) => dispatch({ type: "UPDATE_WIDGET", dashboardId, widgetId, patch }),
      [dispatch]
    ),
    removeWidget: useCallback(
      (dashboardId: string, widgetId: string) =>
        dispatch({ type: "REMOVE_WIDGET", dashboardId, widgetId }),
      [dispatch]
    ),
    bringForward: useCallback(
      (dashboardId: string, widgetId: string) =>
        dispatch({ type: "BRING_FORWARD", dashboardId, widgetId }),
      [dispatch]
    ),
    replaceState: useCallback(
      (s: AppState) => dispatch({ type: "REPLACE_STATE", state: s }),
      [dispatch]
    ),
    importDashboard: useCallback(
      (dashboard: Dashboard, mode: "add" | "replace", replaceId?: string) =>
        dispatch({ type: "IMPORT_DASHBOARD", dashboard, mode, replaceId }),
      [dispatch]
    ),
  };
}

export function flattenVariableToBasic(w: VariableWidget): BasicWidget {
  const text = resolveVariableCopyText(w);
  return {
    id: w.id,
    type: "basic",
    x: w.x,
    y: w.y,
    width: w.width,
    height: w.height,
    zIndex: w.zIndex,
    minimized: false,
    title: w.title,
    text,
  };
}

export function widgetSummaryLabel(w: Widget, maxLen = 28): string {
  const name = w.title.trim();
  if (name) {
    return name.length > maxLen ? name.slice(0, maxLen) + "…" : name;
  }
  if (w.type === "basic") {
    if (w.imageDataUrl) return "Image";
    const t = w.text.trim() || "Basic";
    return t.length > maxLen ? t.slice(0, maxLen) + "…" : t;
  }
  if (w.type === "variable") {
    const t = resolveVariableCopyText(w).trim() || "Variable";
    return t.length > maxLen ? t.slice(0, maxLen) + "…" : t;
  }
  const first = w.rows[0];
  const cols = [...w.columns].sort((a, b) => a.order - b.order);
  const parts = first
    ? cols.map((c) => first.cells[c.id] ?? "").filter(Boolean)
    : [];
  const t = parts.join(" · ") || "List";
  return t.length > maxLen ? t.slice(0, maxLen) + "…" : t;
}

export function resolveVariableCopyText(w: VariableWidget): string {
  return w.template.replace(/\{\{([^}]+)\}\}/g, (full, inner: string) => {
    const key = String(inner).trim();
    const found = Object.entries(w.variables).find(
      ([id, v]) => v.placeholderLabel === key || id === key
    );
    if (!found) return full;
    const [, v] = found;
    return v.inputValue || v.placeholderLabel;
  });
}


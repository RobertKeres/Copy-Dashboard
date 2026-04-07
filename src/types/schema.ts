import { z } from "zod";
import defaultAppStateSeed from "@/data/defaultDashboards.json";
import { listWidgetSuggestedOuterSize } from "@/utils/listColumnLayout";

export const LIST_DELIMITERS = [
  "tab",
  "newline",
  "space",
  "custom",
] as const;
export type ListRowDelimiter = (typeof LIST_DELIMITERS)[number];

export const THEME_IDS = [
  "light",
  "dark",
  "pastel-rose",
  "pastel-mint",
  "pastel-lavender",
  "pastel-peach",
  "pastel-sky",
] as const;
export type ThemeId = (typeof THEME_IDS)[number];

/** Legacy variable widget shape (pre-template); used only for migration. */
const legacySegmentSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), value: z.string() }),
  z.object({ kind: z.literal("var"), varId: z.string() }),
]);

const listColumnSchema = z.object({
  id: z.string(),
  label: z.string().default("Column"),
  copyEnabled: z.boolean(),
  order: z.number(),
  /** User width (px); null/omit = width follows content only. */
  widthPx: z.number().min(48).max(2000).nullable().optional(),
});

const listRowSchema = z.object({
  id: z.string(),
  cells: z.record(z.string()),
  order: z.number(),
});

const variableMapSchema = z.record(
  z.object({
    placeholderLabel: z.string(),
    inputValue: z.string(),
    colorIndex: z.number(),
  })
);

const basicWidgetSchema = z.object({
  id: z.string(),
  type: z.literal("basic"),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  zIndex: z.number(),
  minimized: z.boolean(),
  /** Optional label in the header; shown on minimized chips when set. */
  title: z.string().max(120).default(""),
  text: z.string(),
  /** Pasted or imported image as a data URL (e.g. data:image/png;base64,...). */
  imageDataUrl: z.string().optional(),
});

const variableWidgetSchema = z.object({
  id: z.string(),
  type: z.literal("variable"),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  zIndex: z.number(),
  minimized: z.boolean(),
  title: z.string().max(120).default(""),
  /** Copy text with `{{Var1}}` style tokens (placeholder labels). */
  template: z.string(),
  /** Variable row order (varIds) for add-below / UI. */
  variableOrder: z.array(z.string()),
  variables: variableMapSchema,
});

const listWidgetSchema = z.object({
  id: z.string(),
  type: z.literal("list"),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  zIndex: z.number(),
  minimized: z.boolean(),
  title: z.string().max(120).default(""),
  columns: z.array(listColumnSchema),
  rows: z.array(listRowSchema),
});

export const widgetSchema = z.discriminatedUnion("type", [
  basicWidgetSchema,
  variableWidgetSchema,
  listWidgetSchema,
]);
export type Widget = z.infer<typeof widgetSchema>;
export type BasicWidget = z.infer<typeof basicWidgetSchema>;
export type VariableWidget = z.infer<typeof variableWidgetSchema>;
export type ListWidget = z.infer<typeof listWidgetSchema>;
export type LegacySegment = z.infer<typeof legacySegmentSchema>;
export type VariableValuesMap = z.infer<typeof variableMapSchema>;

export type TemplatePart =
  | { type: "text"; value: string }
  | { type: "var"; varId: string; rawToken: string };

/** Split template into plain text and known `{{Placeholder}}` tokens. */
export function parseTemplateParts(
  template: string,
  variables: VariableValuesMap
): TemplatePart[] {
  const re = /\{\{([^}]+)\}\}/g;
  const parts: TemplatePart[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(template)) !== null) {
    if (m.index > last) {
      parts.push({ type: "text", value: template.slice(last, m.index) });
    }
    const inner = m[1].trim();
    const found = Object.entries(variables).find(
      ([id, v]) => v.placeholderLabel === inner || id === inner
    );
    if (found) {
      parts.push({ type: "var", varId: found[0], rawToken: m[0] });
    } else {
      parts.push({ type: "text", value: m[0] });
    }
    last = m.index + m[0].length;
  }
  if (last < template.length) {
    parts.push({ type: "text", value: template.slice(last) });
  }
  return parts;
}

export function stripPlaceholderToken(
  template: string,
  placeholderLabel: string
): string {
  const escaped = placeholderLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`\\{\\{${escaped}\\}\\}`, "g");
  return template.replace(re, "");
}

export const dashboardSchema = z.object({
  id: z.string(),
  label: z.string(),
  emoji: z.string().optional(),
  widgets: z.array(widgetSchema),
});

export type Dashboard = z.infer<typeof dashboardSchema>;

const uiSchema = z.object({
  sidebarCollapsed: z.boolean(),
  themeId: z.enum(THEME_IDS),
  listRowDelimiter: z.enum(LIST_DELIMITERS),
  customDelimiter: z.string(),
  snapToGrid: z.boolean().default(false),
});

export type AppUI = z.infer<typeof uiSchema>;

export const appStateSchema = z.object({
  version: z.literal(1),
  dashboards: z.array(dashboardSchema),
  activeDashboardId: z.string(),
  ui: uiSchema,
});

export type AppState = z.infer<typeof appStateSchema>;

export const defaultUI: AppUI = {
  sidebarCollapsed: false,
  themeId: "light",
  listRowDelimiter: "tab",
  customDelimiter: "",
  snapToGrid: false,
};

export function createDefaultDashboard(id: string): Dashboard {
  return {
    id,
    label: "Dashboard",
    emoji: "📋",
    widgets: [],
  };
}

export function createBasicWidget(id: string): BasicWidget {
  return {
    id,
    type: "basic",
    x: 48,
    y: 48,
    width: 220,
    height: 120,
    zIndex: 1,
    minimized: false,
    title: "",
    text: "Click to copy",
  };
}

const PASTEL_VAR_COLORS = 6;

export function legacySegmentsToTemplate(
  segments: LegacySegment[],
  variables: VariableWidget["variables"]
): string {
  let s = "";
  for (const seg of segments) {
    if (seg.kind === "text") s += seg.value;
    else {
      const lab = variables[seg.varId]?.placeholderLabel ?? seg.varId;
      s += `{{${lab}}}`;
    }
  }
  return s;
}

export function legacyVariableOrderFromSegments(
  segments: LegacySegment[]
): string[] {
  const ids: string[] = [];
  for (const seg of segments) {
    if (seg.kind === "var" && !ids.includes(seg.varId)) ids.push(seg.varId);
  }
  return ids;
}

export function createVariableWidget(id: string): VariableWidget {
  const varId = crypto.randomUUID();
  return {
    id,
    type: "variable",
    x: 48,
    y: 180,
    width: 280,
    height: 200,
    zIndex: 1,
    minimized: false,
    title: "",
    template: "{{Var1}}",
    variableOrder: [varId],
    variables: {
      [varId]: {
        placeholderLabel: "Var1",
        inputValue: "",
        colorIndex: 0 % PASTEL_VAR_COLORS,
      },
    },
  };
}

/** Rename `Variable_1` → `Var1` in template + placeholderLabel (one-time migration). */
function migrateVariableUnderscoreNamesToVar(
  w: Record<string, unknown>
): Record<string, unknown> {
  if ((w as { type?: string }).type !== "variable") return w;
  const vars = w.variables;
  if (!vars || typeof vars !== "object") return w;
  const variables = { ...(vars as VariableWidget["variables"]) };
  let template = typeof w.template === "string" ? w.template : "";

  for (const [id, v] of Object.entries(variables)) {
    const m = /^Variable_(\d+)$/.exec(v.placeholderLabel);
    if (!m) continue;
    const oldLabel = v.placeholderLabel;
    const newLabel = `Var${m[1]}`;
    variables[id] = { ...v, placeholderLabel: newLabel };
    const esc = oldLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    template = template.replace(
      new RegExp(`\\{\\{${esc}\\}\\}`, "g"),
      `{{${newLabel}}}`
    );
  }

  return { ...w, template, variables };
}

function migrateVariableWidgetRaw(
  w: Record<string, unknown>
): Record<string, unknown> {
  const vars = w.variables;
  if (!vars || typeof vars !== "object") {
    return { ...w, template: "", variableOrder: [] };
  }
  const variables = vars as VariableWidget["variables"];
  const keys = Object.keys(variables);

  const segParse = z.array(legacySegmentSchema).safeParse(w.segments);
  if (segParse.success && segParse.data.length > 0) {
    const template = legacySegmentsToTemplate(segParse.data, variables);
    let variableOrder = legacyVariableOrderFromSegments(segParse.data);
    for (const k of keys) {
      if (!variableOrder.includes(k)) variableOrder.push(k);
    }
    const next = { ...w, template, variableOrder, variables };
    delete (next as { segments?: unknown }).segments;
    return migrateVariableUnderscoreNamesToVar(next);
  }

  const template = typeof w.template === "string" ? w.template : "";
  let variableOrder: string[] = Array.isArray(w.variableOrder)
    ? (w.variableOrder as string[]).filter((id) => id in variables)
    : [];
  for (const k of keys) {
    if (!variableOrder.includes(k)) variableOrder.push(k);
  }
  const next = { ...w, template, variableOrder, variables };
  delete (next as { segments?: unknown }).segments;
  return migrateVariableUnderscoreNamesToVar(next);
}

/** Migrate legacy variable widgets inside a single dashboard (e.g. file import). */
export function migrateDashboardWidgetsRaw(dashboard: unknown): unknown {
  if (!dashboard || typeof dashboard !== "object") return dashboard;
  const d = dashboard as Record<string, unknown>;
  if (!Array.isArray(d.widgets)) return dashboard;
  return {
    ...d,
    widgets: d.widgets.map((widget) =>
      widget &&
      typeof widget === "object" &&
      (widget as { type?: string }).type === "variable"
        ? migrateVariableWidgetRaw(widget as Record<string, unknown>)
        : widget
    ),
  };
}

function migrateAppStateRaw(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.dashboards)) return raw;
  return {
    ...o,
    dashboards: o.dashboards.map((d) => migrateDashboardWidgetsRaw(d)),
  };
}

export function createListWidget(id: string): ListWidget {
  const c1 = crypto.randomUUID();
  const c2 = crypto.randomUUID();
  const r1 = crypto.randomUUID();
  const columns: ListWidget["columns"] = [
    { id: c1, label: "Column 1", copyEnabled: true, order: 0, widthPx: null },
    { id: c2, label: "Column 2", copyEnabled: true, order: 1, widthPx: null },
  ];
  const rows: ListWidget["rows"] = [
    {
      id: r1,
      cells: { [c1]: "Line one", [c2]: "" },
      order: 0,
    },
  ];
  const { width, height } = listWidgetSuggestedOuterSize(columns, rows);
  return {
    id,
    type: "list",
    x: 48,
    y: 320,
    width,
    height,
    zIndex: 1,
    minimized: false,
    title: "",
    columns,
    rows,
  };
}

/** Fresh installs: validated seed from `src/data/defaultDashboards.json`. */
export function createInitialState(): AppState {
  const parsed = parseAppState(defaultAppStateSeed);
  if (parsed) return parsed;
  const dashId = crypto.randomUUID();
  return {
    version: 1,
    dashboards: [createDefaultDashboard(dashId)],
    activeDashboardId: dashId,
    ui: { ...defaultUI },
  };
}

export function parseAppState(raw: unknown): AppState | null {
  const migrated = migrateAppStateRaw(raw);
  const r = appStateSchema.safeParse(migrated);
  return r.success ? r.data : null;
}

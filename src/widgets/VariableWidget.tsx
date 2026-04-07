import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Minus, Plus } from "lucide-react";
import { useAutoFitFontSize } from "@/hooks/useAutoFitFontSize";
import { useClickOutside } from "@/hooks/useClickOutside";
import { copyText } from "@/utils/clipboard";
import {
  type VariableWidget as VW,
  parseTemplateParts,
  stripPlaceholderToken,
} from "@/types/schema";
import {
  flattenVariableToBasic,
  resolveVariableCopyText,
  useDashboardActions,
} from "@/state/store";
import { newId } from "@/utils/id";
import { placeholderColor, variableValueColor } from "./variableColors";
import { WidgetChrome } from "./WidgetChrome";

type Props = {
  widget: VW;
  dashboardId: string;
  onToast: (msg: string) => void;
};

function nextVariableLabel(existing: VW): string {
  const nums = Object.values(existing.variables).map((v) => {
    const v1 = /^Var(\d+)$/.exec(v.placeholderLabel);
    if (v1) return parseInt(v1[1], 10);
    const legacy = /^Variable_(\d+)$/.exec(v.placeholderLabel);
    return legacy ? parseInt(legacy[1], 10) : 0;
  });
  const n = (nums.length ? Math.max(...nums, 0) : 0) + 1;
  return `Var${n}`;
}

function insertAtCursor(
  textarea: HTMLTextAreaElement,
  snippet: string,
  fullText: string,
  onChange: (next: string) => void
) {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const next = fullText.slice(0, start) + snippet + fullText.slice(end);
  onChange(next);
  const pos = start + snippet.length;
  requestAnimationFrame(() => {
    textarea.focus();
    textarea.setSelectionRange(pos, pos);
  });
}

export function VariableWidgetView({ widget, dashboardId, onToast }: Props) {
  const [editing, setEditing] = useState(false);
  const [draftTemplate, setDraftTemplate] = useState(widget.template);
  const shellRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const displayContentRef = useRef<HTMLDivElement>(null);
  const templateAreaRef = useRef<HTMLTextAreaElement>(null);
  const [hoverVarId, setHoverVarId] = useState<string | null>(null);
  const { updateWidget } = useDashboardActions();
  const draftRef = useRef(draftTemplate);
  const editingRef = useRef(editing);
  draftRef.current = draftTemplate;
  editingRef.current = editing;

  useEffect(() => {
    if (!editing) setDraftTemplate(widget.template);
  }, [editing, widget.template]);

  useEffect(() => {
    return () => {
      if (editingRef.current) {
        updateWidget(dashboardId, widget.id, { template: draftRef.current });
      }
    };
  }, [dashboardId, updateWidget, widget.id]);

  useClickOutside(shellRef, editing, () => {
    if (editing) {
      updateWidget(dashboardId, widget.id, { template: draftTemplate });
      setEditing(false);
    }
  });

  useLayoutEffect(() => {
    if (!editing) return;
    const el = templateAreaRef.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange(len, len);
  }, [editing]);

  const varIds = useMemo(
    () =>
      widget.variableOrder.filter((id) => id in widget.variables),
    [widget.variableOrder, widget.variables]
  );

  const copyResolved = useCallback(async () => {
    try {
      await copyText(resolveVariableCopyText(widget));
    } catch {
      onToast("Could not copy to clipboard");
    }
  }, [onToast, widget]);

  const onCopy = useCallback(async () => {
    if (editing) return;
    await copyResolved();
  }, [copyResolved, editing]);

  const onValueKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void copyResolved();
      }
    },
    [copyResolved]
  );

  const addVariableBelow = useCallback(
    (afterVarId: string) => {
      const idx = widget.variableOrder.indexOf(afterVarId);
      if (idx === -1) return;
      const newVid = newId();
      const label = nextVariableLabel(widget);
      const colorIndex = Object.keys(widget.variables).length;
      const nextOrder = [
        ...widget.variableOrder.slice(0, idx + 1),
        newVid,
        ...widget.variableOrder.slice(idx + 1),
      ];
      const nextVars = {
        ...widget.variables,
        [newVid]: {
          placeholderLabel: label,
          inputValue: "",
          colorIndex,
        },
      };
      const insertion = `{{${label}}}`;
      updateWidget(dashboardId, widget.id, {
        variableOrder: nextOrder,
        variables: nextVars,
        template: widget.template + insertion,
      });
      if (editing) {
        setDraftTemplate((t) => t + insertion);
      }
    },
    [dashboardId, editing, updateWidget, widget]
  );

  const deleteVariable = useCallback(
    (varId: string) => {
      const v = widget.variables[varId];
      if (!v) return;
      const ids = varIds;
      if (ids.length === 1 && ids[0] === varId) {
        const basic = flattenVariableToBasic(widget);
        updateWidget(dashboardId, widget.id, () => basic);
        setEditing(false);
        return;
      }
      const nextTemplate = stripPlaceholderToken(
        widget.template,
        v.placeholderLabel
      );
      const { [varId]: _, ...restVars } = widget.variables;
      const nextOrder = widget.variableOrder.filter((id) => id !== varId);
      updateWidget(dashboardId, widget.id, {
        template: nextTemplate,
        variables: restVars,
        variableOrder: nextOrder,
      });
      if (editing) {
        setDraftTemplate((dt) =>
          stripPlaceholderToken(dt, v.placeholderLabel)
        );
      }
    },
    [dashboardId, editing, updateWidget, varIds, widget]
  );

  const updateVarInput = useCallback(
    (varId: string, inputValue: string) => {
      const v = widget.variables[varId];
      if (!v) return;
      updateWidget(dashboardId, widget.id, {
        variables: {
          ...widget.variables,
          [varId]: { ...v, inputValue },
        },
      });
    },
    [dashboardId, updateWidget, widget.id, widget.variables]
  );

  const insertPlaceholder = useCallback(
    (placeholderLabel: string) => {
      const token = `{{${placeholderLabel}}}`;
      if (editing && templateAreaRef.current) {
        insertAtCursor(
          templateAreaRef.current,
          token,
          draftTemplate,
          setDraftTemplate
        );
      } else {
        updateWidget(dashboardId, widget.id, {
          template: widget.template + token,
        });
      }
    },
    [dashboardId, draftTemplate, editing, updateWidget, widget.id, widget.template]
  );

  const headerExtra = (
    <div style={{ padding: "0 8px 6px", display: "flex", flexDirection: "column", gap: 6 }}>
      {varIds.map((vid) => {
        const v = widget.variables[vid];
        if (!v) return null;
        const showRowBtns = hoverVarId === vid;
        const insertTitle = `Insert ${`{{${v.placeholderLabel}}}`} into copy text`;
        return (
          <div
            key={vid}
            style={{ position: "relative", display: "flex", alignItems: "center", gap: 6 }}
            onMouseEnter={() => setHoverVarId(vid)}
            onMouseLeave={() => setHoverVarId(null)}
          >
            <input
              type="text"
              value={v.inputValue}
              onChange={(e) => updateVarInput(vid, e.target.value)}
              onKeyDown={onValueKeyDown}
              placeholder={v.placeholderLabel}
              className="var-input"
              title="Variable value — Enter copies full text"
              aria-label={`Value for ${v.placeholderLabel}`}
              style={{
                flex: 1,
                minWidth: 0,
                height: 32,
                padding: "0 10px",
                borderRadius: 8,
                border: "1px solid var(--border)",
                background: "var(--surface)",
                fontSize: 13,
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                overflow: "hidden",
              }}
            />
            <button
              type="button"
              className="icon-btn"
              title={insertTitle}
              aria-label={insertTitle}
              style={{
                flexShrink: 0,
                height: 32,
                padding: "0 8px",
                fontSize: 11,
                color: "var(--icon-muted)",
                borderRadius: 8,
                border: "1px solid var(--border)",
              }}
              onClick={() => insertPlaceholder(v.placeholderLabel)}
            >
              Insert
            </button>
            {showRowBtns && (
              <div style={{ display: "flex", gap: 2 }}>
                <button
                  type="button"
                  className="icon-btn"
                  title="Add variable below"
                  aria-label="Add variable below"
                  style={{ width: 30, height: 30 }}
                  onClick={() => addVariableBelow(vid)}
                >
                  <Plus size={16} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Remove variable"
                  aria-label="Remove variable"
                  style={{ width: 30, height: 30 }}
                  onClick={() => deleteVariable(vid)}
                >
                  <Minus size={16} strokeWidth={1.75} />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const displayParts = useMemo(
    () => parseTemplateParts(widget.template, widget.variables),
    [widget.template, widget.variables]
  );

  const displayFitKey = useMemo(
    () => `${widget.template}\0${resolveVariableCopyText(widget)}`,
    [widget.template, widget.variables]
  );

  const displayFit = useAutoFitFontSize(
    measureRef,
    displayContentRef,
    displayFitKey,
    widget.width,
    widget.height,
    { enabled: !editing, max: 140 }
  );

  const editFit = useAutoFitFontSize(
    templateAreaRef,
    templateAreaRef,
    draftTemplate,
    widget.width,
    widget.height,
    { mode: "self", enabled: editing, max: 140 }
  );

  const fontSize = editing ? editFit.fontSize : displayFit.fontSize;
  const allowScroll = editing ? editFit.allowScroll : displayFit.allowScroll;

  return (
    <WidgetChrome
      ref={shellRef}
      widget={widget}
      dashboardId={dashboardId}
      editing={editing}
      onEditingChange={(v) => {
        if (editing && !v) {
          updateWidget(dashboardId, widget.id, { template: draftTemplate });
        }
        if (v) setDraftTemplate(widget.template);
        setEditing(v);
      }}
      headerExtra={headerExtra}
    >
      <div
        ref={measureRef}
        style={{
          height: "100%",
          width: "100%",
          minHeight: 0,
          overflow: allowScroll ? "auto" : "hidden",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "flex-start",
          padding: "8px 12px 12px",
          cursor: editing ? "text" : "pointer",
        }}
        onClick={() => void onCopy()}
        onDoubleClick={(e) => {
          e.preventDefault();
          if (editing) return;
          setDraftTemplate(widget.template);
          setEditing(true);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (!editing && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            void onCopy();
          }
        }}
      >
        {editing ? (
          <textarea
            ref={templateAreaRef}
            value={draftTemplate}
            onChange={(e) => setDraftTemplate(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder='Copy text — use Insert or type e.g. {{Var1}}'
            title="Copy text template"
            aria-label="Copy text template"
            style={{
              width: "100%",
              height: "100%",
              minHeight: 72,
              resize: "none",
              border: "1px dashed var(--border)",
              borderRadius: 8,
              padding: "8px 10px",
              background: "var(--surface)",
              fontSize,
              lineHeight: 1.4,
              color: "var(--text)",
              fontFamily: "inherit",
              whiteSpace: "pre-wrap",
              tabSize: 4,
              overflow: allowScroll ? "auto" : "hidden",
            }}
          />
        ) : (
          <div
            ref={displayContentRef}
            style={{
              width: "100%",
              boxSizing: "border-box",
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "flex-start",
              flexWrap: "wrap",
              gap: 4,
              fontSize,
              lineHeight: 1.4,
              textAlign: "left",
              wordBreak: "break-word",
            }}
          >
            {displayParts.length === 0 ? (
              <span style={{ color: "var(--text-muted)" }}>Click to copy</span>
            ) : (
              displayParts.map((part, i) => {
                if (part.type === "text") {
                  return (
                    <span
                      key={i}
                      style={{
                        color: "var(--text)",
                        whiteSpace: "pre-wrap",
                        tabSize: 4,
                      }}
                    >
                      {part.value}
                    </span>
                  );
                }
                const v = widget.variables[part.varId];
                const col = variableValueColor(v?.colorIndex ?? 0);
                const phCol = placeholderColor(v?.colorIndex ?? 0);
                const show = v?.inputValue
                  ? v.inputValue
                  : v?.placeholderLabel ?? part.rawToken;
                return (
                  <span
                    key={i}
                    style={{
                      color: v?.inputValue ? col : phCol,
                      fontWeight: 500,
                      whiteSpace: "pre-wrap",
                      tabSize: 4,
                    }}
                  >
                    {show}
                  </span>
                );
              })
            )}
          </div>
        )}
      </div>
    </WidgetChrome>
  );
}

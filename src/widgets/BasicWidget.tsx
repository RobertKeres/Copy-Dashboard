import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAutoFitFontSize } from "@/hooks/useAutoFitFontSize";
import { useClickOutside } from "@/hooks/useClickOutside";
import { copyText } from "@/utils/clipboard";
import type { BasicWidget as BasicWidgetType } from "@/types/schema";
import { useDashboardActions } from "@/state/store";
import { WidgetChrome } from "./WidgetChrome";

type Props = {
  widget: BasicWidgetType;
  dashboardId: string;
  onToast: (msg: string) => void;
};

export function BasicWidgetView({ widget, dashboardId, onToast }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(widget.text);
  const shellRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const textInnerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef(text);

  textRef.current = text;

  const displayKey = text.trim() ? text : "Click to copy";

  const displayFit = useAutoFitFontSize(
    measureRef,
    textInnerRef,
    displayKey,
    widget.width,
    widget.height,
    { enabled: !editing, max: 160 }
  );

  const editFit = useAutoFitFontSize(
    textareaRef,
    textareaRef,
    text,
    widget.width,
    widget.height,
    { mode: "self", enabled: editing, max: 160 }
  );

  const fontSize = editing ? editFit.fontSize : displayFit.fontSize;
  const allowScroll = editing ? editFit.allowScroll : displayFit.allowScroll;

  useEffect(() => {
    setText(widget.text);
  }, [widget.text]);

  useClickOutside(shellRef, editing, () => setEditing(false));

  useLayoutEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange(len, len);
  }, [editing]);

  const { updateWidget } = useDashboardActions();

  const persistText = useCallback(
    (t: string) => {
      updateWidget(dashboardId, widget.id, { text: t });
    },
    [dashboardId, updateWidget, widget.id]
  );

  useEffect(() => {
    return () => {
      updateWidget(dashboardId, widget.id, { text: textRef.current });
    };
  }, [dashboardId, updateWidget, widget.id]);

  const onEditingChange = useCallback(
    (next: boolean) => {
      if (editing && !next) persistText(textRef.current);
      setEditing(next);
    },
    [editing, persistText]
  );

  const onCopy = useCallback(async () => {
    if (editing) return;
    try {
      await copyText(text);
    } catch {
      onToast("Could not copy to clipboard");
    }
  }, [editing, onToast, text]);

  return (
    <WidgetChrome
      ref={shellRef}
      widget={widget}
      dashboardId={dashboardId}
      editing={editing}
      onEditingChange={onEditingChange}
    >
      <div
        ref={measureRef}
        style={{
          height: "100%",
          width: "100%",
          minHeight: 0,
          overflow: allowScroll ? "auto" : "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "10px 12px",
          cursor: editing ? "text" : "pointer",
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (!editing && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            void onCopy();
          }
        }}
        onClick={() => void onCopy()}
        onDoubleClick={(e) => {
          e.preventDefault();
          if (!editing) setEditing(true);
        }}
      >
        {editing ? (
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              persistText(text);
              setEditing(false);
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              height: "100%",
              minHeight: 80,
              resize: "none",
              border: "none",
              background: "transparent",
              outline: "none",
              fontSize,
              lineHeight: 1.35,
              textAlign: "center",
              overflow: allowScroll ? "auto" : "hidden",
            }}
            aria-label="Widget text"
          />
        ) : (
          <div
            ref={textInnerRef}
            style={{
              width: "100%",
              boxSizing: "border-box",
              fontSize,
              lineHeight: 1.35,
              textAlign: "center",
              wordBreak: "break-word",
              color: "var(--text)",
            }}
          >
            {text || "Click to copy"}
          </div>
        )}
      </div>
    </WidgetChrome>
  );
}

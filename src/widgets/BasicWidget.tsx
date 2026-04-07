import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ImageOff } from "lucide-react";
import { useAutoFitFontSize } from "@/hooks/useAutoFitFontSize";
import { useClickOutside } from "@/hooks/useClickOutside";
import {
  copyImageDataUrl,
  copyText,
  fileToDataUrl,
  getImageFileFromDataTransfer,
} from "@/utils/clipboard";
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

  const hasImage = Boolean(widget.imageDataUrl);

  const displayKey = hasImage
    ? `${widget.imageDataUrl ?? ""}\0${text.trim() ? text : "caption"}`
    : text.trim()
      ? text
      : "Click to copy";

  const displayFit = useAutoFitFontSize(
    measureRef,
    textInnerRef,
    displayKey,
    widget.width,
    widget.height,
    { enabled: !editing && !hasImage, max: 160 }
  );

  const editFit = useAutoFitFontSize(
    textareaRef,
    textareaRef,
    text,
    widget.width,
    widget.height,
    { mode: "self", enabled: editing && !hasImage, max: 160 }
  );

  const fontSize =
    hasImage && !editing ? 13 : editing && hasImage ? 13 : editing ? editFit.fontSize : displayFit.fontSize;
  const allowScroll =
    hasImage && !editing
      ? true
      : editing
        ? hasImage
          ? true
          : editFit.allowScroll
        : displayFit.allowScroll;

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

  const clearImage = useCallback(() => {
    updateWidget(dashboardId, widget.id, { imageDataUrl: undefined });
  }, [dashboardId, updateWidget, widget.id]);

  const onCopy = useCallback(async () => {
    if (editing) return;
    try {
      if (widget.imageDataUrl) {
        await copyImageDataUrl(widget.imageDataUrl);
      } else {
        await copyText(text);
      }
    } catch {
      onToast("Could not copy to clipboard");
    }
  }, [editing, onToast, text, widget.imageDataUrl]);

  const headerToolbarExtra =
    editing && widget.imageDataUrl ? (
      <button
        type="button"
        className="widget-control-btn icon-btn"
        title="Remove image"
        aria-label="Remove image"
        onClick={(e) => {
          e.stopPropagation();
          clearImage();
        }}
      >
        <ImageOff size={15} strokeWidth={1.75} />
      </button>
    ) : null;

  return (
    <WidgetChrome
      ref={shellRef}
      widget={widget}
      dashboardId={dashboardId}
      editing={editing}
      onEditingChange={onEditingChange}
      headerToolbarExtra={headerToolbarExtra}
    >
      <div
        ref={measureRef}
        style={{
          height: "100%",
          width: "100%",
          minHeight: 0,
          overflow: allowScroll ? "auto" : "hidden",
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          justifyContent: "flex-start",
          padding: "10px 12px",
          gap: 8,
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
        {widget.imageDataUrl ? (
          <img
            src={widget.imageDataUrl}
            alt={widget.title.trim() || ""}
            draggable={false}
            style={{
              flex: editing ? "0 1 auto" : "1 1 0",
              minHeight: editing ? 80 : 48,
              maxHeight: editing ? 200 : "none",
              width: "100%",
              objectFit: "contain",
              userSelect: "none",
              pointerEvents: "none",
            }}
          />
        ) : null}
        {editing ? (
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const file = getImageFileFromDataTransfer(e.clipboardData);
              if (!file) return;
              e.preventDefault();
              void fileToDataUrl(file)
                .then((url) =>
                  updateWidget(dashboardId, widget.id, { imageDataUrl: url })
                )
                .catch(() => onToast("Could not read pasted image"));
            }}
            onBlur={() => {
              persistText(text);
              setEditing(false);
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              flex: hasImage ? "0 0 auto" : "1 1 0",
              minHeight: hasImage ? 56 : 80,
              resize: "none",
              border: "none",
              background: "transparent",
              outline: "none",
              fontSize,
              lineHeight: 1.35,
              textAlign: "left",
              whiteSpace: "pre-wrap",
              tabSize: 4,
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
              flex: hasImage ? "0 0 auto" : "1 1 0",
              fontSize,
              lineHeight: 1.35,
              textAlign: "left",
              whiteSpace: "pre-wrap",
              tabSize: 4,
              wordBreak: "break-word",
              color: "var(--text)",
            }}
          >
            {text || (hasImage ? "" : "Click to copy")}
          </div>
        )}
      </div>
    </WidgetChrome>
  );
}

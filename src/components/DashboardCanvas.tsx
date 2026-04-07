import { useEffect } from "react";
import { renderWidget } from "@/widgets/renderWidget";
import { useStore, useDashboardActions } from "@/state/store";
import { useDashboardCanvasArea } from "@/context/DashboardCanvasAreaContext";
import {
  fileToDataUrl,
  getImageFileFromDataTransfer,
} from "@/utils/clipboard";

export function DashboardCanvas({ onToast }: { onToast: (msg: string) => void }) {
  const { activeDashboard } = useStore();
  const { pasteBasicWidget } = useDashboardActions();
  const canvas = useDashboardCanvasArea();

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (
        target.closest(
          'input, textarea, select, [contenteditable="true"]'
        )
      ) {
        return;
      }
      if (target.closest(".widget-shell")) return;
      const dt = e.clipboardData;
      if (!dt) return;
      const file = getImageFileFromDataTransfer(dt);
      if (file) {
        e.preventDefault();
        void fileToDataUrl(file)
          .then((url) => pasteBasicWidget(canvas, { imageDataUrl: url }))
          .catch(() => onToast("Could not read pasted image"));
        return;
      }
      const text = dt.getData("text/plain");
      if (text.length > 0) {
        e.preventDefault();
        pasteBasicWidget(canvas, { text });
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [canvas, onToast, pasteBasicWidget]);

  if (!activeDashboard) return null;
  return (
    <div
      className="dashboard-canvas"
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
      }}
    >
      {activeDashboard.widgets
        .filter((w) => !w.minimized)
        .map((w) => renderWidget(w, activeDashboard.id, onToast))}
    </div>
  );
}

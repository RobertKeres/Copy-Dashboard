import { renderWidget } from "@/widgets/renderWidget";
import { useStore } from "@/state/store";

export function DashboardCanvas({ onToast }: { onToast: (msg: string) => void }) {
  const { activeDashboard } = useStore();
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

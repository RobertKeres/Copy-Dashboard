import type { Widget } from "@/types/schema";
import { BasicWidgetView } from "./BasicWidget";
import { VariableWidgetView } from "./VariableWidget";
import { ListWidgetView } from "./ListWidget";

export function renderWidget(
  w: Widget,
  dashboardId: string,
  onToast: (msg: string) => void
) {
  switch (w.type) {
    case "basic":
      return (
        <BasicWidgetView
          key={w.id}
          widget={w}
          dashboardId={dashboardId}
          onToast={onToast}
        />
      );
    case "variable":
      return (
        <VariableWidgetView
          key={w.id}
          widget={w}
          dashboardId={dashboardId}
          onToast={onToast}
        />
      );
    case "list":
      return (
        <ListWidgetView
          key={w.id}
          widget={w}
          dashboardId={dashboardId}
          onToast={onToast}
        />
      );
    default:
      return null;
  }
}

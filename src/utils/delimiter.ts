import type { ListRowDelimiter } from "@/types/schema";

export function delimiterToString(
  kind: ListRowDelimiter,
  custom: string
): string {
  switch (kind) {
    case "tab":
      return "\t";
    case "newline":
      return "\n";
    case "space":
      return " ";
    case "custom":
      return custom || "";
    default:
      return "\t";
  }
}

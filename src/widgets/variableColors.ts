/** Pastel text colors for variable values (cycle per variable). */
export const VARIABLE_VALUE_COLORS = [
  "#7c6fd1",
  "#4a9b7a",
  "#5b9bd5",
  "#c97b8c",
  "#d4956c",
  "#6fb8b0",
];

export function variableValueColor(index: number): string {
  return VARIABLE_VALUE_COLORS[index % VARIABLE_VALUE_COLORS.length];
}

export function placeholderColor(index: number): string {
  const hex = variableValueColor(index);
  return hex + "aa";
}

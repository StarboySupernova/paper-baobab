export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

// Undated resources are valid. A specified year remains a four-digit number.
export function isValidYear(value) {
  return value === undefined || value === null ||
    (typeof value === "number" && Number.isInteger(value) && value >= MIN_YEAR && value <= MAX_YEAR);
}

export function yearChoices(currentYear = new Date().getFullYear()) {
  const pivot = Math.min(MAX_YEAR, Math.max(MIN_YEAR, currentYear));
  return {
    past: Array.from({ length: pivot - MIN_YEAR + 1 }, (_, i) => pivot - i),
    future: Array.from({ length: MAX_YEAR - pivot }, (_, i) => pivot + i + 1),
  };
}

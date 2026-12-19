export const formatHotkeyKeys = (combo: string) =>
  combo
    .split("+")
    .map((token) => token.trim().toUpperCase())
    .filter(Boolean);

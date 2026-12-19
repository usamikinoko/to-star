const punctuationByCode: Record<string, string> = {
  Comma: ",",
  Period: ".",
  Slash: "/",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
};

export const MODIFIER_KEY_NAMES = new Set(["Control", "Shift", "Alt", "Meta"]);

export const getHotkeyKeyFromEvent = (event: KeyboardEvent) => {
  if (event.code === "Space") {
    return "space";
  }

  const punctuation = punctuationByCode[event.code];

  if (punctuation) {
    return punctuation;
  }

  if (/^Key[A-Z]$/.test(event.code)) {
    return event.code.slice(3).toLowerCase();
  }

  if (/^Digit[0-9]$/.test(event.code)) {
    return event.code.slice(5);
  }

  if (/^F([1-9]|1[0-2])$/.test(event.code)) {
    return event.code.toLowerCase();
  }

  return event.key.toLowerCase();
};

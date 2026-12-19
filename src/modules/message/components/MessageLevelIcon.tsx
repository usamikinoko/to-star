import type { JSX } from "solid-js";
import type { MessageLevel } from "../types/message.types";

type MessageLevelIconProps = {
  level: MessageLevel;
  class?: string;
};

export const MessageLevelIcon = (props: MessageLevelIconProps): JSX.Element => {
  const common = {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round" as const,
    "stroke-linejoin": "round" as const,
    "aria-hidden": true,
    class: props.class ?? "h-4 w-4",
  };

  if (props.level === "debug") {
    return (
      <svg {...common}>
        <rect x="8" y="6" width="8" height="12" rx="4" />
        <path d="m4 10 3 1" />
        <path d="m4 14 3-1" />
        <path d="m20 10-3 1" />
        <path d="m20 14-3-1" />
        <path d="M9 6 7.5 4" />
        <path d="M15 6 16.5 4" />
        <path d="M9 18 7.5 20" />
        <path d="M15 18 16.5 20" />
      </svg>
    );
  }

  if (props.level === "warn") {
    return (
      <svg {...common}>
        <path d="M10.3 3.8 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    );
  }

  if (props.level === "error") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="m15 9-6 6" />
        <path d="m9 9 6 6" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </svg>
  );
};

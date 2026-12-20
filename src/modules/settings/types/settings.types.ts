import type { Component, JSX } from "solid-js";

export type SettingsSectionId =
  | "preferences"
  | "appearance"
  | "shortcuts"
  | "providers"
  | "multi-agent"
  | "context"
  | "security"
  | "backup"
  | "observability"
  | "extensions"
  | "about";

export type SettingsNavIcon = Component<JSX.SvgSVGAttributes<SVGSVGElement>>;

export type SettingsNavItem = {
  id: SettingsSectionId;
  label: string;
  icon: SettingsNavIcon;
};

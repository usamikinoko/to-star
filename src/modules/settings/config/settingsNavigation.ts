import {
  InfoIcon,
  KeyboardIcon,
  PaletteIcon,
  PuzzleIcon,
  ServerIcon,
  SlidersHorizontalIcon,
  WorkflowIcon,
} from "@/shared/ui/icons/SettingsIcons";
import type { SettingsNavItem } from "../types/settings.types";

export const SETTINGS_NAVIGATION_ITEMS: SettingsNavItem[] = [
  { id: "preferences", label: "偏好设置", icon: SlidersHorizontalIcon },
  { id: "appearance", label: "外观", icon: PaletteIcon },
  { id: "shortcuts", label: "快捷键", icon: KeyboardIcon },
  { id: "providers", label: "提供商", icon: ServerIcon },
  { id: "multi-agent", label: "Multi-Agent", icon: WorkflowIcon },
  { id: "extensions", label: "拓展", icon: PuzzleIcon },
  { id: "about", label: "关于", icon: InfoIcon },
];

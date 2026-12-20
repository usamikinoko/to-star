import {
  InfoIcon,
  KeyboardIcon,
  PaletteIcon,
  PuzzleIcon,
  ServerIcon,
  SlidersHorizontalIcon,
  WorkflowIcon,
} from "@/shared/ui/icons/SettingsIcons";
import { ArchiveIcon, CoinsIcon, GaugeIcon, ShieldIcon } from "@/shared/ui/icons/AgentIcons";
import type { SettingsNavItem } from "../types/settings.types";

export const SETTINGS_NAVIGATION_ITEMS: SettingsNavItem[] = [
  { id: "preferences", label: "偏好设置", icon: SlidersHorizontalIcon },
  { id: "appearance", label: "外观", icon: PaletteIcon },
  { id: "shortcuts", label: "快捷键", icon: KeyboardIcon },
  { id: "providers", label: "提供商", icon: ServerIcon },
  { id: "multi-agent", label: "Multi-Agent", icon: WorkflowIcon },
  { id: "context", label: "上下文与 Token", icon: GaugeIcon },
  { id: "security", label: "安全与权限", icon: ShieldIcon },
  { id: "backup", label: "数据与备份", icon: ArchiveIcon },
  { id: "observability", label: "可观测性与成本", icon: CoinsIcon },
  { id: "extensions", label: "扩展", icon: PuzzleIcon },
  { id: "about", label: "关于", icon: InfoIcon },
];

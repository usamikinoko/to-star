import { Dynamic } from "solid-js/web";
import { GaugeIcon, MessageSquareIcon, SparklesIcon } from "@/shared/ui/icons/AgentIcons";
import { InfoIcon, SettingsIcon } from "@/shared/ui/icons/SettingsIcons";
import type { TabIconKind } from "../utils/tabMeta";

const ICONS: Record<TabIconKind, typeof SparklesIcon> = {
  welcome: SparklesIcon,
  workspace: MessageSquareIcon,
  settings: SettingsIcon,
  notfound: InfoIcon,
  dashboard: GaugeIcon,
  about: InfoIcon,
};

type TabIconProps = {
  kind: TabIconKind;
  class?: string;
};

export const TabIcon = (props: TabIconProps) => (
  <Dynamic component={ICONS[props.kind]} class={props.class ?? "h-3.5 w-3.5"} />
);

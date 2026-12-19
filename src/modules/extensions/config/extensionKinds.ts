import type { Component, JSX } from "solid-js";
import { TerminalIcon, SparklesIcon, WrenchIcon, MessageSquareIcon } from "@/shared/ui/icons/AgentIcons";
import type { ExtensionKind } from "../types/extension.types";

export type ExtensionKindMeta = {
  kind: ExtensionKind;
  label: string;
  plural: string;
  navLabel: string;
  description: string;
  addLabel: string;
  dialogTitle: string;
  contentLabel: string;
  contentPlaceholder: string;
  icon: Component<JSX.SvgSVGAttributes<SVGSVGElement>>;
};

export const EXTENSION_META: Record<ExtensionKind, ExtensionKindMeta> = {
  skill: {
    kind: "skill",
    label: "技能",
    plural: "技能",
    navLabel: "技能",
    description: "管理手动添加到本地技能目录的技能说明。",
    addLabel: "添加技能",
    dialogTitle: "技能",
    contentLabel: "技能正文",
    contentPlaceholder: "填写 Markdown 技能说明与使用规则…",
    icon: SparklesIcon,
  },
  tool: {
    kind: "tool",
    label: "工具",
    plural: "工具",
    navLabel: "工具",
    description: "管理手动添加到本地工具目录的工具配置。",
    addLabel: "添加工具",
    dialogTitle: "工具",
    contentLabel: "工具配置",
    contentPlaceholder: "填写工具命令、参数或说明…",
    icon: WrenchIcon,
  },
  prompt: {
    kind: "prompt",
    label: "提示词",
    plural: "提示词",
    navLabel: "提示词",
    description: "维护预设提示词，可在输入框中通过 @ 引用。",
    addLabel: "新增提示词",
    dialogTitle: "提示词",
    contentLabel: "提示词正文",
    contentPlaceholder: "输入提示词正文…",
    icon: MessageSquareIcon,
  },
  mcp: {
    kind: "mcp",
    label: "MCP",
    plural: "MCP",
    navLabel: "MCP",
    description: "管理手动添加到本地 MCP 目录的服务器配置。",
    addLabel: "添加 MCP",
    dialogTitle: "MCP",
    contentLabel: "MCP 配置",
    contentPlaceholder: "填写命令、地址或 JSON 配置…",
    icon: TerminalIcon,
  },
};

export const EXTENSION_KIND_ORDER: ExtensionKind[] = ["skill", "tool", "prompt", "mcp"];

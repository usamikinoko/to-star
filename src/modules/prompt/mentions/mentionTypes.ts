import type { ExtensionItem, ExtensionKind } from "@/modules/extensions/types/extension.types";

export type MentionOption = ExtensionItem & {
  kind: ExtensionKind;
};

export type MentionTrigger = {
  node: Text;
  start: number;
  end: number;
  query: string;
};

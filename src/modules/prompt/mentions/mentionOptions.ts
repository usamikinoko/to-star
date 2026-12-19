import { createMemo } from "solid-js";
import { extensionStore } from "@/modules/extensions/state/extensionStore";
import type { ExtensionKind } from "@/modules/extensions/types/extension.types";
import type { MentionOption } from "./mentionTypes";

const MENTION_KIND_ORDER: ExtensionKind[] = ["prompt", "skill", "tool", "mcp"];

export const useMentionOptions = () => {
  const all = createMemo<MentionOption[]>(() => {
    const list: MentionOption[] = [];

    for (const kind of MENTION_KIND_ORDER) {
      for (const item of extensionStore.listOf(kind)) {
        list.push({ ...item, kind });
      }
    }

    return list;
  });

  const filter = (query: string) => {
    const keyword = query.trim().toLowerCase();

    if (!keyword) {
      return all();
    }

    return all().filter(
      (option) =>
        option.id.toLowerCase().includes(keyword) ||
        option.name.toLowerCase().includes(keyword),
    );
  };

  return { all, filter };
};

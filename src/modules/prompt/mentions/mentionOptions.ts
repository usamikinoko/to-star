import { createMemo } from "solid-js";
import { EXTENSION_KIND_ORDER } from "@/modules/extensions/config/extensionKinds";
import { extensionStore } from "@/modules/extensions/state/extensionStore";
import type { MentionOption } from "./mentionTypes";

export const useMentionOptions = () => {
  const all = createMemo<MentionOption[]>(() => {
    const list: MentionOption[] = [];

    for (const kind of EXTENSION_KIND_ORDER) {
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

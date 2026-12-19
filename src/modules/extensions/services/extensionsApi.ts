import cavemanSkill from "../config/cavemanSkill.md?raw";
import { invokeBackend } from "@/shared/lib/backend";
import type { ExtensionInput, ExtensionItem, ExtensionKind } from "../types/extension.types";

const STORAGE_PREFIX = "to-star.extensions";

const CAVEMAN_DESCRIPTION =
  "Ultra-compressed caveman communication mode. Cut output tokens while keeping full technical accuracy.";

const storageKey = (kind: ExtensionKind) => `${STORAGE_PREFIX}.${kind}`;

const seedItems = (kind: ExtensionKind): ExtensionItem[] => {
  if (kind !== "skill") {
    return [];
  }

  const now = Date.now();
  return [
    {
      id: "caveman",
      name: "Caveman",
      description: CAVEMAN_DESCRIPTION,
      content: cavemanSkill,
      createdAt: now,
      updatedAt: now,
    },
  ];
};

const readFallback = (kind: ExtensionKind): ExtensionItem[] => {
  try {
    const raw = localStorage.getItem(storageKey(kind));

    if (!raw) {
      const seeded = seedItems(kind);
      if (seeded.length > 0) {
        localStorage.setItem(storageKey(kind), JSON.stringify(seeded));
      }
      return seeded;
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExtensionItem[]) : [];
  } catch {
    return seedItems(kind);
  }
};

const writeFallback = (kind: ExtensionKind, items: ExtensionItem[]) => {
  localStorage.setItem(storageKey(kind), JSON.stringify(items));
};

const validId = (id: string) => /^[a-z0-9_-]+$/.test(id);

const normalizeInput = (input: ExtensionInput): ExtensionInput => {
  const id = input.id.trim();

  if (!id || !validId(id)) {
    throw new Error("ID 仅支持小写字母、数字、短横杠和下划线");
  }

  if (!input.name.trim()) {
    throw new Error("名称不能为空");
  }

  return {
    id,
    name: input.name.trim(),
    description: input.description.trim(),
    content: input.content,
  };
};

const sortItems = (items: ExtensionItem[]) =>
  [...items].sort((left, right) => right.updatedAt - left.updatedAt);

export const listExtensionsFromApi = (kind: ExtensionKind) =>
  invokeBackend<ExtensionItem[]>("list_extensions", { kind }, async () =>
    sortItems(readFallback(kind)),
  );

export const saveExtensionToApi = (kind: ExtensionKind, input: ExtensionInput) =>
  invokeBackend<ExtensionItem>("save_extension", { kind, input }, async () => {
    const normalized = normalizeInput(input);
    const items = readFallback(kind);
    const existing = items.find((item) => item.id === normalized.id);
    const now = Date.now();
    const saved: ExtensionItem = {
      ...normalized,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    const next = existing
      ? items.map((item) => (item.id === saved.id ? saved : item))
      : [...items, saved];
    writeFallback(kind, next);
    return saved;
  });

export const deleteExtensionFromApi = (kind: ExtensionKind, id: string) =>
  invokeBackend<void>("delete_extension", { kind, id }, async () => {
    const items = readFallback(kind);

    if (!items.some((item) => item.id === id)) {
      throw new Error(`未找到拓展：${id}`);
    }

    writeFallback(
      kind,
      items.filter((item) => item.id !== id),
    );
  });

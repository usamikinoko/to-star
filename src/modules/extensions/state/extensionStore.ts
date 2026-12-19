import { createSignal } from "solid-js";
import { logError, logInfo, logWarn } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { BUILTIN_TOOLS } from "../config/builtinExtensions";
import {
  deleteExtensionFromApi,
  listExtensionsFromApi,
  saveExtensionToApi,
} from "../services/extensionsApi";
import {
  EXTENSION_KINDS,
  type ExtensionInput,
  type ExtensionItem,
  type ExtensionKind,
} from "../types/extension.types";

const emptyMap = (): Record<ExtensionKind, ExtensionItem[]> => ({
  skill: [],
  tool: [],
  prompt: [],
  mcp: [],
});

const [items, setItems] = createSignal<Record<ExtensionKind, ExtensionItem[]>>(emptyMap());
const [loadedKinds, setLoadedKinds] = createSignal<Record<ExtensionKind, boolean>>({
  skill: false,
  tool: false,
  prompt: false,
  mcp: false,
});
const pending = new Map<ExtensionKind, Promise<ExtensionItem[]>>();

export const ensureExtensionsLoaded = async (kind: ExtensionKind, force = false) => {
  if (loadedKinds()[kind] && !force) {
    return items()[kind];
  }

  if (!force) {
    const inflight = pending.get(kind);
    if (inflight) {
      return inflight;
    }
  }

  const request = listExtensionsFromApi(kind)
    .then((list) => {
      setItems((previous) => ({ ...previous, [kind]: list }));
      setLoadedKinds((previous) => ({ ...previous, [kind]: true }));
      return list;
    })
    .catch((error) => {
      logWarn("extensions", `读取拓展失败：${kind} ${getErrorMessage(error)}`);
      throw error;
    })
    .finally(() => {
      pending.delete(kind);
    });

  pending.set(kind, request);
  return request;
};

export const ensureAllExtensionsLoaded = () =>
  Promise.all(EXTENSION_KINDS.map((kind) => ensureExtensionsLoaded(kind).catch(() => [])));

const saveExtension = async (
  kind: ExtensionKind,
  input: ExtensionInput,
  originalId?: string,
): Promise<ExtensionItem> => {
  try {
    const saved = await saveExtensionToApi(kind, input);

    if (originalId && originalId !== saved.id) {
      await deleteExtensionFromApi(kind, originalId);
    }

    await ensureExtensionsLoaded(kind, true);
    logInfo("extensions", `保存拓展：${kind}/${saved.id}`);
    notifyInfo(`已保存${kind === "prompt" ? "提示词" : "拓展"}「${saved.name}」`);
    return saved;
  } catch (error) {
    const message = getErrorMessage(error);
    logError("extensions", `保存拓展失败：${kind} ${message}`);
    notifyError(message);
    throw error;
  }
};

const deleteExtension = async (kind: ExtensionKind, item: ExtensionItem) => {
  try {
    await deleteExtensionFromApi(kind, item.id);
    await ensureExtensionsLoaded(kind, true);
    logInfo("extensions", `删除拓展：${kind}/${item.id}`);
    notifyInfo(`已删除「${item.name}」`);
  } catch (error) {
    const message = getErrorMessage(error);
    logError("extensions", `删除拓展失败：${kind}/${item.id} ${message}`);
    notifyError(message);
    throw error;
  }
};

const listOf = (kind: ExtensionKind): ExtensionItem[] => {
  const stored = items()[kind];

  if (kind !== "tool") {
    return stored;
  }

  const builtinIds = new Set(BUILTIN_TOOLS.map((item) => item.id));
  return [...BUILTIN_TOOLS, ...stored.filter((item) => !builtinIds.has(item.id))];
};

export const extensionStore = {
  items,
  loadedKinds,
  listOf,
  ensureLoaded: ensureExtensionsLoaded,
  loadAll: ensureAllExtensionsLoaded,
  save: saveExtension,
  remove: deleteExtension,
};

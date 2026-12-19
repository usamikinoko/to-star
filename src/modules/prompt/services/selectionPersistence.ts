import { invokeBackend } from "@/shared/lib/backend";
import type { WelcomeSelection } from "../types/prompt.types";

const STORAGE_KEY = "to-star.welcome-selection";
const emptySelection: WelcomeSelection = {
  providerId: null,
  modelId: null,
  thinkingLevel: null,
};

const readFallback = (): WelcomeSelection => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return emptySelection;
    }

    const parsed = JSON.parse(raw);

    return {
      providerId: typeof parsed?.providerId === "string" ? parsed.providerId : null,
      modelId: typeof parsed?.modelId === "string" ? parsed.modelId : null,
      thinkingLevel: typeof parsed?.thinkingLevel === "string" ? parsed.thinkingLevel : null,
    };
  } catch {
    return emptySelection;
  }
};

export const loadWelcomeSelection = () =>
  invokeBackend<WelcomeSelection>("get_welcome_selection", undefined, async () => readFallback());

export const saveWelcomeSelection = (selection: WelcomeSelection) =>
  invokeBackend<void>("save_welcome_selection", { selection }, async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
  });

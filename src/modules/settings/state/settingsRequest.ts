import { createSignal } from "solid-js";

const [request, setRequest] = createSignal<{ section: string; seq: number } | null>(null);
let seq = 0;

export const settingsSectionRequest = request;

export const requestSettingsSection = (section: string) => {
  seq += 1;
  setRequest({ section, seq });
};

export const consumeSettingsSectionRequest = () => setRequest(null);

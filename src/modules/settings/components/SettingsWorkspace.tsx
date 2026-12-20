import { createEffect, createSignal, Match, on, Switch } from "solid-js";
import { BackupSettings } from "@/modules/backup/components/BackupSettings";
import { ContextSettings } from "@/modules/context/components/ContextSettings";
import { ExtensionsSettings } from "@/modules/extensions/components/ExtensionsSettings";
import { MultiAgentSettings } from "@/modules/multi-agent/components/MultiAgentSettings";
import { ObservabilitySettings } from "@/modules/observability/components/ObservabilitySettings";
import { AppearanceSettings } from "@/modules/preferences/components/AppearanceSettings";
import { PreferencesSettings } from "@/modules/preferences/components/PreferencesSettings";
import { ProvidersSettings } from "@/modules/providers/components/ProvidersSettings";
import { SecuritySettings } from "@/modules/security/components/SecuritySettings";
import { useTabViewport } from "@/modules/tabs/hooks/useTabViewport";
import { tabStore } from "@/modules/tabs/state/tabStore";
import { ShortcutsSettings } from "../sections/shortcuts/ShortcutsSettings";
import { SETTINGS_NAVIGATION_ITEMS } from "../config/settingsNavigation";
import { settingsSectionRequest, consumeSettingsSectionRequest } from "../state/settingsRequest";
import type { SettingsSectionId } from "../types/settings.types";
import { SettingsSidebar } from "./SettingsSidebar";

const validSection = (value: string): SettingsSectionId =>
  SETTINGS_NAVIGATION_ITEMS.some((item) => item.id === value)
    ? (value as SettingsSectionId)
    : "preferences";

export const SettingsWorkspace = () => {
  const [activeSection, setActiveSection] = createSignal<SettingsSectionId>(
    validSection(tabStore.settingsSectionOf()),
  );
  const viewport = useTabViewport();

  createEffect(
    on(
      () => tabStore.activeTabId(),
      () => setActiveSection(validSection(tabStore.settingsSectionOf())),
    ),
  );

  createEffect(() => {
    const request = settingsSectionRequest();

    if (!request) {
      return;
    }

    const section = validSection(request.section);
    setActiveSection(section);
    tabStore.setSettingsSection(section);
    consumeSettingsSectionRequest();
    queueMicrotask(() => viewport.reset());
  });

  const selectSection = (section: SettingsSectionId) => {
    if (section === activeSection()) {
      return;
    }

    setActiveSection(section);
    tabStore.setSettingsSection(section);
    queueMicrotask(() => viewport.reset());
  };

  return (
    <div
      ref={viewport.ref}
      onScroll={viewport.onScroll}
      class="flex h-full w-full justify-center overflow-y-auto px-6 py-8"
    >
      <div class="flex w-full max-w-[980px] items-start gap-8">
        <SettingsSidebar
          activeSection={activeSection()}
          onSelect={selectSection}
        />
        <section class="settings-content min-w-0 flex-1">
          <Switch>
            <Match when={activeSection() === "preferences"}>
              <PreferencesSettings />
            </Match>
            <Match when={activeSection() === "appearance"}>
              <AppearanceSettings />
            </Match>
            <Match when={activeSection() === "shortcuts"}>
              <ShortcutsSettings />
            </Match>
            <Match when={activeSection() === "providers"}>
              <ProvidersSettings />
            </Match>
            <Match when={activeSection() === "multi-agent"}>
              <MultiAgentSettings />
            </Match>
            <Match when={activeSection() === "context"}>
              <ContextSettings />
            </Match>
            <Match when={activeSection() === "security"}>
              <SecuritySettings />
            </Match>
            <Match when={activeSection() === "backup"}>
              <BackupSettings />
            </Match>
            <Match when={activeSection() === "observability"}>
              <ObservabilitySettings />
            </Match>
            <Match when={activeSection() === "extensions"}>
              <ExtensionsSettings />
            </Match>
          </Switch>
        </section>
      </div>
    </div>
  );
};

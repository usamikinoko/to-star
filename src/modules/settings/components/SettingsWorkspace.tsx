import { createSignal, Match, Switch } from "solid-js";
import { ExtensionsSettings } from "@/modules/extensions/components/ExtensionsSettings";
import { ProvidersSettings } from "@/modules/providers/components/ProvidersSettings";
import { ShortcutsSettings } from "../sections/shortcuts/ShortcutsSettings";
import type { SettingsSectionId } from "../types/settings.types";
import { SettingsSidebar } from "./SettingsSidebar";

export const SettingsWorkspace = () => {
  const [activeSection, setActiveSection] = createSignal<SettingsSectionId>("preferences");

  return (
    <div class="flex h-full w-full justify-center overflow-y-auto px-6 py-8">
      <div class="flex w-full max-w-[980px] items-start gap-8">
        <SettingsSidebar
          activeSection={activeSection()}
          onSelect={setActiveSection}
        />
        <section class="min-w-0 flex-1">
          <Switch>
            <Match when={activeSection() === "shortcuts"}>
              <ShortcutsSettings />
            </Match>
            <Match when={activeSection() === "providers"}>
              <ProvidersSettings />
            </Match>
            <Match when={activeSection() === "extensions"}>
              <ExtensionsSettings />
            </Match>
            <Match
              when={
                activeSection() !== "shortcuts" &&
                activeSection() !== "providers" &&
                activeSection() !== "extensions"
              }
            >
              <div class="h-full w-full" />
            </Match>
          </Switch>
        </section>
      </div>
    </div>
  );
};

import { ApplicationMenu } from "@/modules/application-menu/components/ApplicationMenu";
import { GlobalSearchButton } from "@/modules/global-search/components/GlobalSearchButton";
import { TabBar } from "@/modules/tabs/components/TabBar";
import { WindowControls } from "@/modules/window-controls/components/WindowControls";

export const TitleBar = () => (
  <header
    class="flex h-8 shrink-0 select-none items-center justify-between gap-1"
    data-tauri-drag-region
  >
    <div class="flex shrink-0 items-center gap-0.5 pl-1.5">
      <ApplicationMenu />
      <GlobalSearchButton />
    </div>
    <TabBar />
    <WindowControls />
  </header>
);

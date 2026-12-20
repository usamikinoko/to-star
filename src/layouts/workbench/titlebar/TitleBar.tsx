import { ApplicationMenu } from "@/modules/application-menu/components/ApplicationMenu";
import { GlobalSearchButton } from "@/modules/global-search/components/GlobalSearchButton";
import { TabBar } from "@/modules/tabs/components/TabBar";
import { WindowControls } from "@/modules/window-controls/components/WindowControls";
import {
  startDraggingWindow,
  toggleMaximizeWindow,
} from "@/modules/window-controls/services/windowControlService";

const INTERACTIVE_SELECTOR =
  "button,input,textarea,select,a,[role='tab'],[role='menuitem'],[contenteditable='true'],[data-no-drag]";

const isInteractiveTarget = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest(INTERACTIVE_SELECTOR));

export const TitleBar = () => {
  const handleMouseDown = (event: MouseEvent) => {
    if (event.button !== 0 || event.detail > 1 || isInteractiveTarget(event.target)) {
      return;
    }

    void startDraggingWindow();
  };

  const handleDoubleClick = (event: MouseEvent) => {
    if (isInteractiveTarget(event.target)) {
      return;
    }

    void toggleMaximizeWindow();
  };

  return (
    <header
      class="flex h-8 shrink-0 select-none items-center justify-between gap-1"
      onMouseDown={handleMouseDown}
      onDblClick={handleDoubleClick}
    >
      <div class="flex shrink-0 items-center gap-1 pl-2">
        <ApplicationMenu />
        <GlobalSearchButton />
      </div>
      <TabBar />
      <WindowControls />
    </header>
  );
};

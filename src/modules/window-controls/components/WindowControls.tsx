import {
  CloseIcon,
  MaximizeIcon,
  MinimizeIcon,
} from "@/shared/ui/icons/AppIcons";
import { useWindowControls } from "../hooks/useWindowControls";
import { WindowControlButton } from "./WindowControlButton";

export const WindowControls = () => {
  const controls = useWindowControls();

  return (
    <div class="flex items-center gap-0.5">
      <WindowControlButton label="隐藏" onClick={controls.minimize}>
        <MinimizeIcon class="h-3 w-3" />
      </WindowControlButton>
      <WindowControlButton label="窗口缩放" onClick={controls.toggleMaximize}>
        <MaximizeIcon class="h-3 w-3" />
      </WindowControlButton>
      <WindowControlButton label="关闭" tone="danger" onClick={controls.close}>
        <CloseIcon class="h-3 w-3" />
      </WindowControlButton>
    </div>
  );
};

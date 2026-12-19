import { Button } from "@/shared/ui/button";
import { ArrowUpIcon } from "@/shared/ui/icons/AppIcons";
import { StopIcon } from "@/shared/ui/icons/AgentIcons";
import type { PromptConfigController } from "../hooks/usePromptConfig";
import { PromptModelSelector } from "./PromptModelSelector";
import { PromptThinkingMenu } from "./PromptThinkingMenu";

type PromptConfigBarProps = {
  config: PromptConfigController;
  busy?: boolean;
  canSubmit: boolean;
  onSubmit: () => void;
  onStop?: () => void;
};

export const PromptConfigBar = (props: PromptConfigBarProps) => (
  <div class="flex items-center justify-between gap-2 px-2.5 pb-2">
    <div class="flex min-w-0 items-center gap-1">
      <PromptModelSelector
        providers={props.config.providers()}
        selectedProvider={props.config.selectedProvider()}
        selectedModel={props.config.selectedModel()}
        onSelect={props.config.selectModel}
      />
      <PromptThinkingMenu
        options={props.config.thinkingOptions()}
        value={props.config.thinkingLevel()}
        onChange={props.config.selectThinking}
      />
    </div>
    {props.busy ? (
      <Button
        variant="outline"
        size="icon"
        aria-label="停止生成"
        class="h-7 w-7 shrink-0 rounded-[4px] border-border py-0 text-muted-foreground transition-colors hover:border-destructive hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-destructive/40"
        onClick={() => props.onStop?.()}
      >
        <StopIcon class="h-3 w-3 fill-current" />
      </Button>
    ) : (
      <Button
        variant="default"
        size="icon"
        aria-label="提交"
        class="h-7 w-7 shrink-0 rounded-[4px] py-0"
        disabled={!props.canSubmit}
        onClick={props.onSubmit}
      >
        <ArrowUpIcon class="h-4 w-4" />
      </Button>
    )}
  </div>
);

import { useNavigate } from "@solidjs/router";
import { createSession } from "@/modules/agent/services/agentApi";
import { setPendingPrompt } from "@/modules/agent/state/pendingPrompt";
import { logError, logInfo } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import {
  PromptComposer,
  type PromptSubmitPayload,
} from "@/modules/prompt/components/PromptComposer";
import { useTabViewport } from "@/modules/tabs/hooks/useTabViewport";
import { WelcomeConfigArea } from "@/modules/welcome/components/WelcomeConfigArea";
import { APP_ROUTES } from "@/shared/config/routes";
import { getErrorMessage } from "@/shared/lib/backend";

export const WelcomePage = () => {
  const navigate = useNavigate();
  const viewport = useTabViewport();

  const handleSubmit = async (payload: PromptSubmitPayload) => {
    try {
      const session = await createSession();
      setPendingPrompt(session.id, {
        text: payload.text,
        config: {
          providerId: payload.provider.id,
          modelId: payload.model.id,
          thinkingLevel: payload.thinkingLevel,
        },
      });
      logInfo("welcome", `创建会话并进入工作页：${session.id}`);
      navigate(`${APP_ROUTES.workspace}/${session.id}`);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("welcome", `创建会话失败：${message}`);
      notifyError(message);
      throw error;
    }
  };

  return (
    <div
      ref={viewport.ref}
      onScroll={viewport.onScroll}
      class="flex h-full w-full items-center justify-center overflow-y-auto p-6"
    >
      <div class="flex w-full max-w-[980px] flex-col gap-4">
        <PromptComposer onSubmit={handleSubmit} />
        <WelcomeConfigArea />
      </div>
    </div>
  );
};

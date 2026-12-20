import { askConfirm } from "@/shared/ui/confirm";
import { invokeBackend } from "@/shared/lib/backend";
import type { AgentApprovalRequest } from "../types/agent.types";

let queue: Promise<void> = Promise.resolve();

export const handleApprovalRequest = (request: AgentApprovalRequest) => {
  queue = queue.then(async () => {
    let approved = false;

    try {
      approved = await askConfirm({
        title: "允许执行工具操作？",
        message: `${request.toolLabel}\n\n原因：${request.reason}\n\n${request.detail}`,
        confirmText: "允许",
        cancelText: "拒绝",
        danger: true,
      });
    } catch {
      approved = false;
    }

    await invokeBackend<void>(
      "resolve_approval",
      { requestId: request.requestId, approved },
      async () => undefined,
    ).catch(() => undefined);
  });

  return queue;
};

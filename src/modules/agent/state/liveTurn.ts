import type { AgentRollback, AgentStep } from "../types/agent.types";

export type LiveSegment = {
  text: string;
  steps: AgentStep[];
};

export type LiveTurn = {
  segments: LiveSegment[];
  startedAt: number;
  notice: string | null;
};

export const toStep = (patch: Partial<AgentStep> & Pick<AgentStep, "id" | "kind">) => ({
  title: patch.kind === "tool" ? patch.title || "工具调用" : "思考",
  detail: patch.detail ?? "",
  status: patch.status ?? "running",
  startedAt: patch.startedAt ?? Date.now(),
  ...patch,
}) as AgentStep;

export const updateCurrentSegment = (
  current: LiveTurn,
  updater: (segment: LiveSegment) => LiveSegment,
): LiveTurn => {
  const segments: LiveSegment[] =
    current.segments.length > 0 ? [...current.segments] : [{ text: "", steps: [] }];
  const index = segments.length - 1;
  segments[index] = updater(segments[index]);
  return { ...current, segments, notice: null };
};

let liveSeq = 0;

export const liveThinkStep = (): AgentStep => {
  liveSeq += 1;
  return {
    id: `live-think-${liveSeq}`,
    kind: "think",
    title: "思考",
    detail: "",
    status: "running",
    startedAt: Date.now(),
  };
};

export const applyRollback = (current: LiveTurn, rollback: AgentRollback): LiveTurn => {
  let segments = [...current.segments];

  if (rollback.segmentCount === 0) {
    segments = [];
  } else if (typeof rollback.segmentCount === "number") {
    const prefix = segments.slice(0, Math.max(0, rollback.segmentCount - 1));

    if (rollback.segment) {
      segments = [
        ...prefix,
        {
          text: rollback.segment.text,
          steps: rollback.segment.steps.map(toStep),
        },
      ];
    } else {
      segments = segments.slice(0, rollback.segmentCount);
    }
  } else if (rollback.segment) {
    const restored = {
      text: rollback.segment.text,
      steps: rollback.segment.steps.map(toStep),
    };

    if (segments.length > 0) {
      segments[segments.length - 1] = restored;
    } else {
      segments = [restored];
    }
  }

  if (rollback.removeSteps && rollback.removeSteps.length > 0) {
    const removed = new Set(rollback.removeSteps);

    if (segments.length > 0) {
      const last = segments[segments.length - 1];
      segments[segments.length - 1] = {
        ...last,
        steps: last.steps.filter((step) => !removed.has(step.id)),
      };
    }
  }

  return { ...current, segments };
};

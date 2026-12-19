import type { AgentUsage } from "../types/agent.types";

export const formatDuration = (ms: number | null | undefined) => {
  const value = Math.max(ms ?? 0, 0);
  return value < 1000 ? `${Math.round(value)}ms` : `${(value / 1000).toFixed(1)}s`;
};

export const formatCompact = (value: number) => {
  if (value < 1000) {
    return String(Math.max(0, Math.round(value)));
  }

  return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)}k`;
};

export const formatClock = (at: number) => {
  const date = new Date(at);
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  const now = new Date();

  if (date.toDateString() === now.toDateString()) {
    return time;
  }

  return `${date.getMonth() + 1}-${date.getDate()} ${time}`;
};

export const formatRelativeTime = (at: number, now = Date.now()) => {
  const diff = Math.max(now - at, 0);
  const minutes = Math.floor(diff / 60_000);

  if (minutes < 1) {
    return "刚刚";
  }

  if (minutes < 60) {
    return `${minutes} 分钟前`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} 小时前`;
  }

  const days = Math.floor(hours / 24);

  if (days < 30) {
    return `${days} 天前`;
  }

  const date = new Date(at);
  const nowDate = new Date(now);
  const prefix = date.getFullYear() === nowDate.getFullYear() ? "" : `${date.getFullYear()}-`;
  return `${prefix}${date.getMonth() + 1}-${date.getDate()}`;
};

export const usageTotal = (usage: AgentUsage | null | undefined) => {
  if (!usage) {
    return 0;
  }

  return usage.input + usage.output + usage.cacheRead + usage.cacheWrite;
};

import { createSignal } from "solid-js";
import type { ConfirmOptions } from "./confirm.types";

type PendingConfirm = ConfirmOptions & {
  resolve: (confirmed: boolean) => void;
};

const [pendingConfirm, setPendingConfirm] = createSignal<PendingConfirm | null>(null);

export const confirmState = pendingConfirm;

export const askConfirm = (options: ConfirmOptions): Promise<boolean> =>
  new Promise((resolve) => {
    const current = pendingConfirm();

    if (current) {
      current.resolve(false);
    }

    setPendingConfirm({ ...options, resolve });
  });

export const settleConfirm = (confirmed: boolean) => {
  const current = pendingConfirm();

  if (!current) {
    return;
  }

  setPendingConfirm(null);
  current.resolve(confirmed);
};

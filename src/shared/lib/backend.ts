export const isTauriRuntime = () =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const invokeBackend = async <T>(
  command: string,
  args: Record<string, unknown> | undefined,
  fallback: () => Promise<T>,
): Promise<T> => {
  if (!isTauriRuntime()) {
    return fallback();
  }

  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
};

export const getErrorMessage = (error: unknown): string => {
  if (typeof error === "string") {
    return error;
  }

  if (error instanceof Error) {
    return error.message;
  }

  try {
    return JSON.stringify(error);
  } catch {
    return "操作失败";
  }
};

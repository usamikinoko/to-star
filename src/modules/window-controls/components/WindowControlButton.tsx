import type { JSX } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

type WindowControlButtonProps = {
  label: string;
  tone?: "default" | "danger";
  onClick: () => void;
  children: JSX.Element;
};

export const WindowControlButton = (props: WindowControlButtonProps) => (
  <Button
    variant="ghost"
    size="icon"
    aria-label={props.label}
    class={cn(
      "h-6 w-8 rounded-[4px] py-0",
      props.tone === "danger" &&
        "hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-destructive/40",
    )}
    onClick={props.onClick}
  >
    {props.children}
  </Button>
);

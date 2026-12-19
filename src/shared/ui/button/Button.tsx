import type { VariantProps } from "class-variance-authority";
import { splitProps, type JSX } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { buttonVariants } from "./buttonVariants";

export type ButtonProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export const Button = (props: ButtonProps) => {
  const [local, others] = splitProps(props, ["class", "variant", "size", "type"]);

  return (
    <button
      type={local.type ?? "button"}
      class={cn(buttonVariants({ variant: local.variant, size: local.size }), local.class)}
      {...others}
    />
  );
};

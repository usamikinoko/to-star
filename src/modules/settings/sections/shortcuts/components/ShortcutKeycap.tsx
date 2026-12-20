type ShortcutKeycapProps = {
  label: string;
};

export const ShortcutKeycap = (props: ShortcutKeycapProps) => (
  <span class="flex h-7 min-w-7 select-none items-center justify-center rounded-[4px] bg-secondary px-2 text-sm font-medium leading-none text-secondary-foreground">
    {props.label}
  </span>
);

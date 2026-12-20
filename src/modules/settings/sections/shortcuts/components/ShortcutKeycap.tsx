type ShortcutKeycapProps = {
  label: string;
};

export const ShortcutKeycap = (props: ShortcutKeycapProps) => (
  <span class="flex h-7 min-w-7 select-none items-center justify-center rounded-[4px] bg-keycap px-2 text-[13px] font-medium leading-none text-keycap-foreground">
    {props.label}
  </span>
);

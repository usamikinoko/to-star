type ShortcutKeycapProps = {
  label: string;
};

export const ShortcutKeycap = (props: ShortcutKeycapProps) => (
  <span class="flex h-7 min-w-7 select-none items-center justify-center rounded-[4px] bg-[#ececec] px-2 text-sm font-medium leading-none text-[#4a4a4a]">
    {props.label}
  </span>
);

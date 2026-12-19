export const dropdownContentStyles =
  "z-50 min-w-40 overflow-hidden rounded-[4px] border border-border bg-popover p-1 text-popover-foreground shadow-floating outline-none";

export const dropdownSubContentStyles = `${dropdownContentStyles} min-h-8`;

export const dropdownItemStyles =
  "relative flex h-7 cursor-default select-none items-center rounded-[4px] px-2 text-left text-[13px] text-foreground outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground";

export const dropdownSubTriggerStyles = `${dropdownItemStyles} justify-between gap-4 data-[expanded]:bg-accent data-[expanded]:text-accent-foreground`;

export const dropdownLabelStyles =
  "flex h-7 select-none items-center px-2 text-left text-[13px] font-semibold text-foreground";

export const dropdownSeparatorStyles = "-mx-1 my-1 h-px bg-border";

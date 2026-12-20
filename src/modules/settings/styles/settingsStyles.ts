export const settingsStyles = {
  page: "flex w-full flex-col gap-6",
  header: "flex flex-col gap-1",
  pageTitle: "text-[18px] font-bold leading-7 text-foreground",
  pageSubtitle: "text-sm leading-5 text-muted-foreground",
  section: "flex flex-col",
  sectionTitle: "mb-2 text-sm font-semibold leading-5 text-foreground",
  card: "overflow-hidden rounded-[4px] border border-border bg-card shadow-soft",
  cardRow: "flex items-center justify-between gap-4 px-4 py-3",
  field: "flex min-w-0 flex-col gap-2",
  label: "text-[13px] font-medium leading-5 text-foreground",
  description: "text-[13px] leading-5 text-muted-foreground",
  text: "text-[13px] leading-5 text-foreground",
  input:
    "h-9 w-full rounded-[4px] border border-border bg-card px-3 text-[13px] leading-5 text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
  textarea:
    "min-h-[80px] w-full resize-none rounded-[4px] border border-border bg-card px-3 py-2 text-[13px] leading-5 text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
  button: "h-8 px-4 text-[13px]",
  secondaryButton: "h-8 px-3 text-[13px]",
  emptyState:
    "flex h-16 items-center justify-center px-4 text-center text-[13px] text-muted-foreground",
} as const;

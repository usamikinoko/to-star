export type ApplicationMenuItem = {
  id: string;
  label: string;
  href?: string;
  shortcut?: string;
};

export type ApplicationMenuSection = {
  id: string;
  label: string;
  items: ApplicationMenuItem[];
};

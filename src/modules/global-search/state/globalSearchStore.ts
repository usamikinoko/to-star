import { createSignal } from "solid-js";

const [open, setOpen] = createSignal(false);

export const globalSearchOpen = open;

export const openGlobalSearch = () => setOpen(true);

export const closeGlobalSearch = () => setOpen(false);

export const toggleGlobalSearch = () => setOpen((value) => !value);

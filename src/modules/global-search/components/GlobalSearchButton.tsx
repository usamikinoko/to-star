import { Button } from "@/shared/ui/button";
import { SearchIcon } from "@/shared/ui/icons/AppIcons";
import { openGlobalSearch } from "../state/globalSearchStore";

export const GlobalSearchButton = () => (
  <Button
    variant="ghost"
    size="icon"
    aria-label="全局搜索"
    class="h-8 w-8 rounded-[4px] py-0"
    onClick={() => openGlobalSearch()}
  >
    <SearchIcon class="h-4 w-4" />
  </Button>
);

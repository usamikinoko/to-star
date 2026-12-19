import { Button } from "@/shared/ui/button";
import { SearchIcon } from "@/shared/ui/icons/AppIcons";

export const GlobalSearchButton = () => (
  <Button
    variant="ghost"
    size="icon"
    aria-label="全局搜索"
    class="h-6 w-6 rounded-[4px] py-0"
  >
    <SearchIcon class="h-3.5 w-3.5" />
  </Button>
);

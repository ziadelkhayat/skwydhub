import { MdDarkMode, MdLightMode } from "react-icons/md";
import { Button } from "@/components/tremor/Button";
import { useTheme } from "@/contexts";

export default function ThemeToggler() {
  const { toggleTheme } = useTheme();

  return (
    <Button type="button" onClick={toggleTheme} className="gap-2 size-14 rounded-full">
      <MdDarkMode className="size-4 shrink-0 block dark:hidden" />
      <MdLightMode className="size-4 shrink-0 hidden dark:block" />
    </Button>
  );
}

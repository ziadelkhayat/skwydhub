import { RiMoonLine, RiSunLine } from "@remixicon/react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/contexts";

export default function ThemeToggler() {
  const { toggleTheme } = useTheme();

  return (
    <Button onClick={toggleTheme} className="size-14 rounded-full">
      <RiMoonLine className="block dark:hidden" />
      <RiSunLine className="hidden dark:block" />
    </Button>
  );
}

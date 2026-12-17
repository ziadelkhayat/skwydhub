// Tremor dashboard template user profile button + menu.
import { useNavigate } from "react-router";
import { RiArrowRightUpLine, RiComputerLine, RiMoonLine, RiMore2Fill, RiSettings5Line, RiSunLine } from "@remixicon/react";
import { cx, focusRing } from "@/components/tremor/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSubMenu, DropdownMenuSubMenuContent, DropdownMenuSubMenuTrigger, DropdownMenuTrigger } from "@/components/tremor/Dropdown";
import { useTheme } from "@/contexts/theme-lib";
import { useAuth } from "@/lib/auth-context";
import { isAr, tf } from "@/lib/i18n";

export function UserMenu({ compact }: { compact?: boolean }) {
  const { staff, signOut } = useAuth();
  const go = useNavigate();
  const { themeMode, setThemeMode } = useTheme();
  const name = staff?.name || tf("Account"), ini = name.split(/\s+/).filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const avatar = <span className={cx("flex shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-xs text-gray-700 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300", compact ? "size-7" : "size-8")} aria-hidden="true">{ini}</span>;
  return (
    <DropdownMenu dir={isAr() ? "rtl" : "ltr"}>
      <DropdownMenuTrigger aria-label={tf("User settings")} className={cx("outline-none", cx("group flex items-center rounded-md text-sm font-medium text-gray-900 hover:bg-gray-100 data-[state=open]:bg-gray-100 dark:text-gray-50 hover:dark:bg-gray-400/10 data-[state=open]:dark:bg-gray-400/10", compact ? "p-1" : "w-full justify-between p-2", focusRing))}>
        {compact ? avatar : <>
          <span className="flex min-w-0 items-center gap-3">{avatar}<span className="truncate">{name}</span></span>
          <RiMore2Fill className="size-4 shrink-0 text-gray-500 group-hover:text-gray-700 group-hover:dark:text-gray-400" aria-hidden="true" />
        </>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={compact ? "end" : "start"} className="sm:!min-w-[calc(var(--radix-dropdown-menu-trigger-width))]">
        <DropdownMenuGroup>
          <DropdownMenuSubMenu>
            <DropdownMenuSubMenuTrigger>{tf("Theme")}</DropdownMenuSubMenuTrigger>
            <DropdownMenuSubMenuContent>
              <DropdownMenuRadioGroup value={themeMode} onValueChange={v => setThemeMode(v as any)}>
                <DropdownMenuRadioItem aria-label={tf("Light")} value="light"><RiSunLine className="size-4 shrink-0" aria-hidden="true" />{tf("Light")}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem aria-label={tf("Dark")} value="dark"><RiMoonLine className="size-4 shrink-0" aria-hidden="true" />{tf("Dark")}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem aria-label={tf("System")} value="auto"><RiComputerLine className="size-4 shrink-0" aria-hidden="true" />{tf("System")}</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubMenuContent>
          </DropdownMenuSubMenu>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => go("/account")} className="gap-2"><RiSettings5Line className="size-4 shrink-0" aria-hidden="true" />{tf("Account settings")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => go("/subscription")} className="gap-2"><RiArrowRightUpLine className="size-4 shrink-0" aria-hidden="true" />{tf("Subscription")}</DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => signOut()}>{tf("Sign out")}</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

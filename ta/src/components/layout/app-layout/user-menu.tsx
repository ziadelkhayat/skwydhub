// Tremor dashboard template user profile button + menu.
import { RiArrowRightUpLine, RiMore2Fill, RiSettings3Line } from "@remixicon/react";
import { useNavigate } from "react-router";
import { cx, focusRing } from "@/components/tremor/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/tremor/Dropdown";
import { Button } from "@/components/tremor/Button";
import { useAuth } from "@/lib/auth-context";
import { isAr, tf } from "@/lib/i18n";

export function UserMenu({ compact }: { compact?: boolean }) {
  const { staff, signOut } = useAuth();
  const go = useNavigate();
  const name = staff?.name || tf("Account"), ini = name.split(/\s+/).filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const avatar = <span className={cx("flex shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-xs text-gray-700 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300", compact ? "size-10 text-sm" : "size-8")} aria-hidden="true">{ini}</span>;
  return (
    <DropdownMenu dir={isAr() ? "rtl" : "ltr"}>
      <DropdownMenuTrigger aria-label={tf("User settings")} className={cx("outline-none", cx("group flex items-center rounded-md text-sm font-medium text-gray-900 hover:bg-gray-100 data-[state=open]:bg-gray-100 dark:text-gray-50 hover:dark:bg-gray-400/10 data-[state=open]:dark:bg-gray-400/10", compact ? "p-1" : "w-full justify-between p-2", focusRing))}>
        {compact ? avatar : <>
          <span className="flex min-w-0 items-center gap-3">{avatar}<span className="truncate">{name}</span></span>
          <RiMore2Fill className="size-4 shrink-0 text-gray-500 group-hover:text-gray-700 group-hover:dark:text-gray-400" aria-hidden="true" />
        </>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={compact ? "end" : "start"} className="sm:!min-w-[calc(var(--radix-dropdown-menu-trigger-width))]">
        {/* Foodics profile menu: who is signed in, My Account, Subscription, then a full-width Logout */}
        <div className="px-2 pt-1.5 pb-2"><p className="text-base font-semibold text-gray-900 dark:text-gray-50">{name}</p></div>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => go("/account")} className="gap-2 font-semibold"><RiSettings3Line className="size-4 shrink-0" aria-hidden="true" />{tf("My Account")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => go("/subscription")} className="gap-2"><RiArrowRightUpLine className="size-4 shrink-0" aria-hidden="true" />{tf("Subscription")}</DropdownMenuItem>
        </DropdownMenuGroup>
        <div className="p-2"><Button type="button" className="w-full" onClick={() => signOut()}>{tf("Logout")}</Button></div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

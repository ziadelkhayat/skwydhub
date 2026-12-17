import { RiLoader2Fill } from "@remixicon/react";
import { AppSidebar } from "./sidebar";
import { ScrollToTop } from "@/components/shared/scroll-to-top";
import React, { Suspense } from "react";
import { Outlet, useLocation } from "react-router";
import { GroupTabs } from "./group-tabs";
import { Blocked, SubBar } from "@/lib/access";
import { useAccess } from "@/lib/access-lib";
import { GlobalSearch } from "./global-search";
import { UserMenu } from "./user-menu";
import { tf, translated } from "@/lib/i18n";
import { useBoLang } from "@/lib/use-bo-lang";

export default function AppLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const acc = useAccess();
  const lang = useBoLang(pathname), ltrPage = lang === "ar" && !translated(pathname);   // a page not in Arabic yet keeps English, left to right, inside the Arabic frame

  return (
    <div key={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="min-h-svh bg-white dark:bg-gray-950">
      <AppSidebar />

      <main className="min-w-0 lg:ps-[296px]">
        <div>
        {/* the Foodics Console top bar (lg+): 80px, search on the left, the signed-in user on the right */}
        <header className="sticky top-0 z-40 hidden h-20 items-center justify-between gap-4 border-b border-gray-200 bg-white px-10 lg:flex dark:border-gray-800 dark:bg-gray-950"><GlobalSearch /><UserMenu compact /></header>

        <div dir={ltrPage ? "ltr" : undefined} className="mx-auto w-full min-w-0 max-w-(--breakpoint-2xl) p-4 sm:px-6 sm:pt-8 sm:pb-10 lg:px-10 lg:pt-12"><SubBar /><GroupTabs />{!acc.ready ? null : acc.canOpen(pathname) ? <Suspense fallback={<div className="flex justify-center py-20"><RiLoader2Fill role="status" aria-label={tf("Loading")} className="size-8 shrink-0 animate-spin text-blue-500" /></div>}><div key={pathname} className="contents">{children ?? <Outlet />}</div></Suspense> : <Blocked path={pathname} />}</div>
        </div>
      </main>
      <ScrollToTop />
    </div>
  );
}

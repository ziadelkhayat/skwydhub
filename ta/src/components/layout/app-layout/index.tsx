import { RiLoader2Fill } from "@remixicon/react";
import { AppSidebar } from "./sidebar";
import { ScrollToTop } from "@/components/shared/scroll-to-top";
import React, { Suspense } from "react";
import { Outlet, useLocation } from "react-router";
import { GroupTabs } from "./group-tabs";
import { Blocked, SubBar } from "@/lib/access";
import { useAccess } from "@/lib/access-lib";
import { GlobalSearch } from "./global-search";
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

      <main className="min-w-0 lg:ps-72">
        <div>
        {/* search at the top of the page (lg+); the signed-in user is at the bottom of the menu, as in Tremor's dashboard template */}
        <div className="hidden items-center gap-4 px-10 pt-6 lg:flex"><GlobalSearch /></div>

        <div dir={ltrPage ? "ltr" : undefined} className="mx-auto w-full min-w-0 max-w-(--breakpoint-2xl) p-4 sm:px-6 sm:pt-8 sm:pb-10 lg:px-10 lg:pt-2"><SubBar /><GroupTabs />{!acc.ready ? null : acc.canOpen(pathname) ? <Suspense fallback={<div className="flex justify-center py-20"><RiLoader2Fill role="status" aria-label={tf("Loading")} className="size-8 shrink-0 animate-spin text-blue-500" /></div>}><div key={pathname} className="contents">{children ?? <Outlet />}</div></Suspense> : <Blocked path={pathname} />}</div>
        </div>
      </main>
      <ScrollToTop />
    </div>
  );
}

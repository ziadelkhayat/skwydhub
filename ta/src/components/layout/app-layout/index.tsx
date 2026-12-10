import { AppSidebar } from "./sidebar";
import { ScrollToTop } from "@/components/shared/scroll-to-top";
import React, { Suspense } from "react";
import { Outlet, useLocation } from "react-router";
import { GroupTabs } from "./group-tabs";
import { Blocked, SubBar, useAccess } from "@/lib/access";
import { UserMenu } from "./user-menu";
import { GlobalSearch } from "./global-search";

export default function AppLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const acc = useAccess();


  return (
    <div className="min-h-svh bg-white dark:bg-gray-950 lg:bg-(--portal-canvas)">
      <AppSidebar />

      {/* the page sits in a white panel on the gray canvas, beside the menu (Soft Indigo) */}
      <main className="min-w-0 lg:py-2 lg:pr-2 lg:pl-60">
        <div className="min-h-[calc(100svh-1rem)] bg-white lg:rounded-[18px] lg:border lg:border-gray-200/80 dark:bg-gray-950 lg:dark:border-gray-800">
        {/* the signed-in user, top right (lg+; below lg it is in the top bar) */}
        <div className="hidden items-center justify-between gap-4 px-6 pt-4 lg:flex"><GlobalSearch /><UserMenu top /></div>

        <div className="mx-auto w-full min-w-0 max-w-(--breakpoint-2xl) p-4 sm:px-6 sm:pt-8 sm:pb-10 lg:px-10 lg:pt-2"><SubBar /><GroupTabs />{!acc.ready ? null : acc.canOpen(pathname) ? <Suspense fallback={<div className="flex justify-center py-20"><span className="size-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" /></div>}>{children ?? <Outlet />}</Suspense> : <Blocked path={pathname} />}</div>
        </div>
      </main>
      <ScrollToTop />
    </div>
  );
}

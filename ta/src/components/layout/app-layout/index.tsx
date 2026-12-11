import { AppSidebar } from "./sidebar";
import { ScrollToTop } from "@/components/shared/scroll-to-top";
import { cn } from "@/utils";
import React, { Suspense } from "react";
import { Outlet, useLocation } from "react-router";
import { GroupTabs } from "./group-tabs";
import { Blocked, SubBar, useAccess } from "@/lib/access";
import { UserMenu } from "./user-menu";
import { GlobalSearch } from "./global-search";
import { startCountUp } from "@/lib/countUp";

export default function AppLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const acc = useAccess();
  React.useEffect(() => { startCountUp(); }, []);   // Bento: headline numbers count up

  const isAiRoute =
    pathname.startsWith("/ai-chat") || pathname.startsWith("/ai-settings");

  // Route-specific styles for the main content container
  const getRouteSpecificStyles = () => {
    if (isAiRoute) {
      return "flex-1 min-h-0 flex flex-col";
    }
    return "mx-auto w-full min-w-0 max-w-(--breakpoint-2xl) p-4 sm:px-6 sm:pt-8 sm:pb-10 lg:px-10 lg:pt-2";
  };

  return (
    <div className={cn("min-h-svh bg-white dark:bg-gray-950", isAiRoute && "h-svh overflow-hidden")}>
      <AppSidebar />

      {/* Bento: the page's tiles sit straight on the gray canvas (dark: #09090F), beside the white menu */}
      <main className={cn("min-w-0 lg:py-2 lg:pr-3 lg:pl-[calc(var(--sb-w,15rem)+0.75rem)] lg:transition-[padding] lg:duration-200", isAiRoute && "h-svh overflow-hidden")}>
        <div className="min-h-[calc(100svh-1rem)]">
        {/* the signed-in user, top right (lg+; below lg it is in the top bar) */}
        {!isAiRoute ? <div className="hidden items-center justify-between gap-4 px-6 pt-4 lg:flex"><GlobalSearch /><UserMenu top /></div> : null}

        <div className={getRouteSpecificStyles()}><SubBar /><GroupTabs />{!acc.ready ? null : acc.canOpen(pathname) ? <Suspense fallback={<div className="flex justify-center py-20"><span className="size-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-500" /></div>}><div key={pathname} className="bento-page contents">{children ?? <Outlet />}</div></Suspense> : <Blocked path={pathname} />}</div>
        </div>
      </main>
      <ScrollToTop />
    </div>
  );
}

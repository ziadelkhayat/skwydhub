import { ThemeProvider } from "@/contexts";
import { StrictMode, Suspense, type ComponentType, type ReactNode } from "react";
import { HashRouter } from "react-router";
import { AuthProvider } from "@/lib/auth";
import { BackOffice, PageRoutes } from "./App";
import { AdminApp } from "./admin-lazy";
import { isAdmin } from "./start";

// The back office and admin site, shared by the Vite entry (main.tsx) and the Next.js one (backoffice/); start.ts runs first.
// Vite: hash routes (#/orders) and every page from PageRoutes. Next.js passes its own Router (react-router following Next.js's
// router, on real addresses) and the page Next.js picked as children.
export function Root({ Router = HashRouter, children }: { Router?: ComponentType<{ children: ReactNode }>; children?: ReactNode }) {
  return (
    <StrictMode>
      <Router>
        <ThemeProvider>
          {/* the outer Suspense catches any lazy page loaded outside a page's own loader */}
          <Suspense fallback={null}>
            {isAdmin() ? <AdminApp /> : <AuthProvider>
              <BackOffice>{children ?? <PageRoutes />}</BackOffice>
            </AuthProvider>}
          </Suspense>
        </ThemeProvider>
      </Router>
    </StrictMode>
  );
}

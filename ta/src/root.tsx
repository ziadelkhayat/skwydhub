import { ThemeProvider } from "@/contexts";
import { StrictMode, Suspense } from "react";
import { BrowserRouter, HashRouter } from "react-router";
import { prefix, usesPaths } from "@/lib/route";
import { AuthProvider } from "@/lib/auth";
import App from "./App";
import { AdminApp } from "./admin-lazy";
import { isAdmin } from "./start";

// The back office and admin site, shared by the Vite entry (main.tsx) and the Next.js one (backoffice/); start.ts runs first.
export function Root() {
  // hash routes in the Vite build (#/orders), real addresses under Next.js (/next/orders)
  const Router = usesPaths() ? BrowserRouter : HashRouter;
  return (
    <StrictMode>
      <Router basename={usesPaths() ? prefix() || "/" : undefined}>
        <ThemeProvider>
          {/* the outer Suspense catches any lazy page loaded outside a page's own loader */}
          <Suspense fallback={null}>
            {isAdmin() ? <AdminApp /> : <AuthProvider>
              <App />
            </AuthProvider>}
          </Suspense>
        </ThemeProvider>
      </Router>
    </StrictMode>
  );
}

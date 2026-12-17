import { ALL_ROUTES } from "@/paths";
import { PageRoutes } from "../_shell/client";

// the pages not moved to Next.js yet (every address in ta/src/paths.ts): one page each, so each opens on its own; react-router
// (PageRoutes) shows the page inside the layout's frame
export function generateStaticParams() {
  return ALL_ROUTES.map(r => ({ slug: [r] }));
}

export default function Page() {
  return <PageRoutes />;
}

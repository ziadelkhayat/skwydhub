import { ALL_ROUTES } from "@/paths";
import { PageRoutes } from "../_shell/client";
import { MOVED } from "../_pages/moved";

// the pages not moved to Next.js yet (the addresses in ta/src/paths.ts that aren't in MOVED): one page each, so each opens on its own; react-router
// (PageRoutes) shows the page inside the layout's frame
export function generateStaticParams() {
  return ALL_ROUTES.filter(r => !MOVED.includes(r)).map(r => ({ slug: [r] }));
}

export default function Page() {
  return <PageRoutes />;
}

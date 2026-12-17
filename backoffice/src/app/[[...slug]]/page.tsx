import { ALL_ROUTES } from "@/paths";
import { ClientOnly } from "./client";

// one page for each back-office address (/, /orders, /sales-reports…), so each opens on its own; every one starts the same
// single-page app, whose router (react-router, on real addresses here) shows the page
export function generateStaticParams() {
  return [{ slug: [""] }, ...ALL_ROUTES.map(r => ({ slug: [r] }))];
}

export default function Page() {
  return <ClientOnly />;
}

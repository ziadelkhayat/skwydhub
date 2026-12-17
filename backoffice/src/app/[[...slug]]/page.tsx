import { ClientOnly } from "./client";

// one page for every address for now (the back office's own router picks the page); built once, at /
export function generateStaticParams() {
  return [{ slug: [""] }];
}

export default function Page() {
  return <ClientOnly />;
}

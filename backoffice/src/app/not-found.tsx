import { ClientOnly } from "./[[...slug]]/client";

// an address with no page of its own (404.html): the back office opens anyway and shows its own "not here" page (NotMoved),
// as an unknown #/address does in the Vite build
export default function NotFound() {
  return <ClientOnly />;
}

// POS messages, all in the Tremor Toast (the Toaster is in PosApp):
//  notify(): a message that stops something ("Add items to the cart first"); the field it is about shakes for a moment
//  note(): a plain message ("Order sent", "Draft saved")
//  bar(): connection changes ("Back online")
//  banner(): a new order waiting, with Open
//  saleTick(): a sale is done
import { toast } from "@/components/tremor/lib/useToast";

const show = (text: string, variant: "info" | "success" | "warning" | "error", duration = Math.min(4000, 1800 + text.length * 25)) => { toast({ title: text, variant, duration }); };

// a message that stops an input: the box it is about shakes for a moment (the one being typed in, else the first one marked wrong)
function nudge() {
  const a = document.activeElement as HTMLElement | null;
  const t = (a && a.matches("input, textarea, select") ? a : null) || document.querySelector<HTMLElement>("[role=dialog] [aria-invalid=true], [aria-invalid=true]");
  if (!t) return; t.classList.remove("pos-nudge"); void t.offsetWidth; t.classList.add("pos-nudge"); setTimeout(() => t.classList.remove("pos-nudge"), 450);
}

// a plain message: the Call Center's and the POS's "Order sent", "Draft saved"…
export const note = (text: string, variant?: string) => show(text, variant === "error" ? "error" : "success");

export const bar = (text: string) => show(text, "info", 2200);

export function banner(text: string, onOpen: () => void) {
  toast({ title: text, variant: "info", duration: 8000, action: { label: "Open", altText: "Open the order", onClick: onOpen } });
}

export const notify = (text: string) => { nudge(); show(text, /^Couldn't|^Could not/.test(text) ? "error" : "warning"); };

// a sale is done
export const saleTick = () => show("Sale complete", "success", 2000);

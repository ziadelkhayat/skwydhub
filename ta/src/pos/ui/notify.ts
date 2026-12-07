// POS messages, from Tremor's toast: short, gone after a couple of seconds. They slide in from the top (index.css, .pos toasts).
import { toast } from "@/components/tremor/lib/useToast";
// a message that stops an input: the box it is about shakes for a moment (the one being typed in, else the first one marked wrong)
export function nudge(el?: Element | null) {
  const a = document.activeElement as HTMLElement | null;
  const t = (el as HTMLElement | null) || (a && a.matches("input, textarea, select") ? a : null) || document.querySelector<HTMLElement>("[role=dialog] [aria-invalid=true], [aria-invalid=true]");
  if (!t) return; t.classList.remove("pos-nudge"); void t.offsetWidth; t.classList.add("pos-nudge"); setTimeout(() => t.classList.remove("pos-nudge"), 450);
}
export const notify = (text: string, variant: "info" | "success" | "warning" | "error" = "info") => {
  toast({ title: text, variant, duration: Math.min(4500, 1800 + text.length * 25) });
  if (variant !== "success") nudge();
};

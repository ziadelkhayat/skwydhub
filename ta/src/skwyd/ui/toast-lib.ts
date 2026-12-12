// toast("Saved") / toast("Couldn't save", "error"): a Tremor Toast (the Toaster itself is in toast.tsx).
import { toast as tremorToast } from "@/components/tremor/lib/useToast";
export function toast(text: string, kind: "success" | "error" = "success") {
  tremorToast({ title: text, variant: kind, duration: 3200 });
}


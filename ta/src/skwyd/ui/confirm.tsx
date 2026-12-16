// askYes("…") → a Tremor Dialog with Cancel / Confirm (instead of the browser's confirm()); resolves true or false.
// askText("…") → the same with a Tremor Input (instead of the browser's prompt()); resolves the text, or null when cancelled.
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/tremor/Dialog";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { useState, useSyncExternalStore } from "react";
import { cur, subs, type Q } from "./confirm-lib";
import { t as tr } from "@/lib/i18n";


function Ask({ q }: { q: NonNullable<Q> }) {
  const [v, setV] = useState("");
  return (
    <Dialog open onOpenChange={o => !o && q.done(null)}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-md" aria-describedby={undefined}>
        <form onSubmit={e => { e.preventDefault(); q.done(q.input ? v : ""); }} className="grid gap-4">
          <DialogHeader className="pe-8">
            <DialogTitle>{tr("Are you sure?")}</DialogTitle>
            <DialogDescription className="mt-1 whitespace-pre-line text-sm leading-6">{q.text}</DialogDescription>
          </DialogHeader>
          {q.input ? <Input autoFocus value={v} onChange={e => setV(e.target.value)} placeholder={q.input.placeholder} aria-label={q.input.placeholder || tr("Answer")} /> : null}
          <DialogFooter className="gap-2 sm:space-x-0 mt-2">
            <Button type="button" variant="secondary" className="w-full sm:w-fit" onClick={() => q.done(null)}>{tr(document.documentElement.classList.contains("bo") ? "Close" : "Cancel")}</Button>
            <Button variant={q.danger ? "destructive" : "primary"} type="submit" className="w-full sm:w-fit">{tr(q.ok)}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function ConfirmHost() {
  const q = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => cur, () => cur);
  return q ? <Ask key={q.text} q={q} /> : null;
}

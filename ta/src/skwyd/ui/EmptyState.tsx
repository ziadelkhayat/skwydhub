import { RiInboxLine } from "@remixicon/react";
// Tremor Blocks empty state: a dashed box with an icon, a title and a short line (actions under it).
// In the back office it is the Foodics empty note instead: the line alone, centred, in the page's text colour.

export function EmptyState({ text, title, children }: { text: string; title?: string; children?: React.ReactNode }) {
  if (typeof document !== "undefined" && document.documentElement.classList.contains("bo")) return (
    <div className="mx-auto max-w-3xl px-6 py-8 text-center text-base text-gray-900 dark:text-gray-50">
      <p>{text}</p>
      {children && <div className="mt-4 flex justify-center gap-2">{children}</div>}
    </div>
  );
  return (
    <div className="flex min-h-44 items-center justify-center rounded-md border border-dashed border-gray-300 p-6 text-center dark:border-gray-800">
      <div className="max-w-sm">
        <RiInboxLine className="mx-auto size-7 text-gray-500 dark:text-gray-400" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-gray-900 dark:text-gray-50">{title || "Nothing here yet"}</p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{text}</p>
        {children && <div className="mt-4 flex justify-center gap-2">{children}</div>}
      </div>
    </div>
  );
}

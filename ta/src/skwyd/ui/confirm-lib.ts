// askYes / askText: the questions ConfirmHost (confirm.tsx) shows, kept out of that file so it only exports components.
export type Q = { text: string; ok: string; danger: boolean; input?: { placeholder: string }; done: (v: string | null) => void } | null;
export let cur: Q = null; export const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const ask = (q: Omit<NonNullable<Q>, "done">) => new Promise<string | null>(res => { cur = { ...q, done: v => { cur = null; emit(); res(v); } }; emit(); });
export const askYes = async (text: string, ok = "Confirm", danger = false) => (await ask({ text, ok, danger })) != null;
export const askText = (text: string, ok = "Confirm", danger = false, placeholder = "") => ask({ text, ok, danger, input: { placeholder } });

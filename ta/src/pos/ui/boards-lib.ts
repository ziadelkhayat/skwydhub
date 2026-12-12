import type { Row } from "../lib/db";
// boards-lib.ts: helpers of Boards.tsx (kept apart so that file exports only components)

export const ordRef = (o: Row) => (o.no ? "#" + o.no : o.ref || "—").replace(/^#/, "");

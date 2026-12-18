// Back-office addresses that are Next.js pages of their own (src/app/<address>/page.tsx), not the catch-all's: [...slug] leaves
// them out. scripts/check-paths.mjs checks that each has its page.
export const MOVED = ["orders", "order"];

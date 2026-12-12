import { useEffect, useState } from "react";
/** the clock for what a page shows ("today", overdue, this month, the greeting): read once, then moved on every minute */
export function useNow(every = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const x = setInterval(() => setNow(Date.now()), every); return () => clearInterval(x); }, [every]);
  return now;
}

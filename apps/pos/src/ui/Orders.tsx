// An order's reference on the register: its call number, else its web / call center reference.
import type { Row } from "../lib/db";

export const ordRef = (o: Row) => (o.no ? "#" + o.no : o.ref || "—").replace(/^#/, "");

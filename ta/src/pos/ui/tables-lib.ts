"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// tables-lib.ts: helpers of Tables.tsx (kept apart so that file exports only components)
import { t as tr } from "@/lib/i18n";

export const tblParts = (n: any) => String(n || "").split("+").map(x => x.trim()).filter(Boolean);   // merged tables are saved as "3+4"

/** a table's name in English, for printed slips: "Table 3", "Tables 3 + 4", or its own name ("Terrace 2") */
export const tblLblEn = (n: any) => { const l = tblParts(n); if (!l.length) return String(n || ""); return l.every(x => /^\d+$/.test(x)) ? (l.length > 1 ? "Tables " : "Table ") + l.join(" + ") : l.join(" + "); };
/** a table's name on screen, in the POS's language */
export const tblLbl = (n: any) => { const l = tblParts(n); if (!l.length) return String(n || ""); return l.every(x => /^\d+$/.test(x)) ? tr(l.length > 1 ? "Tables {n}" : "Table {n}", { n: l.join(" + ") }) : l.join(" + "); };
/** "Free" for a table (not the price word "Free", which is another word in Arabic) */
export const freeTx = () => { const v = tr("Free (table)"); return v === "Free (table)" ? "Free" : v; };

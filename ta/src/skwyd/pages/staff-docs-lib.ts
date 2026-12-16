import { t as tr } from "@/lib/i18n";

// Staff document types and the default rules (kept out of StaffDocs.tsx so that file only exports components).
export const DOC_TYPES = ["ID Card", "Passport", "Employment Contract", "Health Certificate", "Work Permit", "Residence Permit", "Driving License", "Criminal Record", "CV", "Bank Details"];
export const DEF = { required: ["ID Card", "Employment Contract", "Health Certificate"], remindDays: 30, checklist: ["Signed the employment contract", "Received the uniform", "Food safety training", "POS training (PIN and register)", "Shown the kitchen and hygiene rules", "Added to the team group chat"] };
/** a document type or checklist step as shown: they are saved as typed, so the built-in English ones show in the page's language
 *  (translated when called, not at load: the language can change) */
export const docName = (x?: string) => (x ? tr(x) : "");

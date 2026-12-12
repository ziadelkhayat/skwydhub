// Small pieces the list settings (configs.tsx) draw with: bold and grey text, the Active badge and the store form.
import { lazy } from "react";
import { Badge } from "@/components/ui/badge";

export const StoreForm = lazy(() => import("../pages/Store").then(m => ({ default: m.StoreForm })));
export const B = ({ children }: { children: React.ReactNode }) => <span className="font-medium text-gray-900 dark:text-gray-50">{children}</span>;
export const Note = ({ children }: { children: React.ReactNode }) => <span className="text-gray-500 dark:text-gray-400">{children}</span>;
export const OnOff = ({ on }: { on: boolean }) => <Badge variant="light" color={on ? "success" : "gray"}>{on ? "Active" : "Inactive"}</Badge>;

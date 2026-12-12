// The id a Field gives its control (kept out of field.tsx so that file only exports components).
import { createContext, useContext } from "react";
export const FieldContext = createContext<{ id: string } | undefined>(undefined);
export const useField = () => useContext(FieldContext);

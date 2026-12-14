// Keeps the back office's language in step with the signed-in user's Account → Language and the open page (see ./i18n).
import { useEffect } from "react";
import { useAuth } from "./auth-context";
import { useCol } from "./db";
import { setBoLang, setPagePath, useLang } from "./i18n";

export function useBoLang(pathname: string) {
  const { staff } = useAuth(), users = useCol("users");
  const mine = (users || []).find(u => !u.deleted && staff?.userId && u.userId === staff.userId)?.language as string | undefined;
  useEffect(() => { if (mine) setBoLang(mine); }, [mine]);   // another device's choice
  useEffect(() => { setPagePath(); }, [pathname]);   // html dir follows the open page
  return useLang();
}

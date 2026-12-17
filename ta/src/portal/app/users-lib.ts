// Users helpers: the owner's and admins' rows, and a user's roles (roleIds, or the older single roleId).
import type { Row } from "@/lib/db";

export const isAdminRow = (r: Row) => r.role === "owner" || r.role === "admin";
export const roleIdsOf = (u: Row): string[] => u.roleIds?.length ? u.roleIds : u.roleId ? [u.roleId] : [];

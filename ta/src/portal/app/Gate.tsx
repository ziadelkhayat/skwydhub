// Signed-in staff only: the same sign-in session as before (lib/auth); signed out, the Tremor login page shows
import { Outlet } from "react-router";
import { AuthProvider } from "@/lib/auth";
import { useAuth } from "@/lib/auth-context";
import Login from "./Login";

function Inner() {
  const { staff, loading, message } = useAuth();
  if (loading) return <div className="flex min-h-dvh items-center justify-center bg-white dark:bg-gray-950" role="status" aria-label="Loading">
    <span className="size-6 animate-spin rounded-full border-2 border-gray-300 border-t-blue-500 dark:border-gray-700 dark:border-t-blue-500" /></div>;
  if (!staff) return <Login message={message} />;
  return <Outlet />;
}
export default function Gate() { return <AuthProvider><Inner /></AuthProvider>; }

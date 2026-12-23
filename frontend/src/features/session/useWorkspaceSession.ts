import { useCallback, useEffect, useState } from "react";
import { authFetch, getApiUrl, logoutSession, refreshSession } from "@/lib/auth";
import { useRouter } from "next/navigation";
import type { UserProfile, WorkspaceItem } from "@/types";

export function useWorkspaceSession(activeRequest: React.RefObject<AbortController | null>) {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceItem | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState(false);
  const handleLogout = useCallback(async () => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setAuthChecking(true);
    const confirmed = await logoutSession();
    router.replace(confirmed ? "/login" : "/login?logout=unconfirmed");
  }, [router, activeRequest]);
  useEffect(() => {
    const endSession = () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
      setAuthChecking(true);
      router.replace("/login");
    };
    const controller = new AbortController();
    const { signal } = controller;
    let lastRefresh = 0;
    const refreshIfDue = () => {
      if (!document.hidden && Date.now() - lastRefresh >= 30 * 60 * 1000) {
        lastRefresh = Date.now();
        void refreshSession();
      }
    };
    let refreshTimer: ReturnType<typeof setInterval> | null = null;
    window.addEventListener("smartdoc-session-ended", endSession);
    const init = async () => {
      try {
        const me = await authFetch(`${getApiUrl()}/api/v1/auth/session?profile=true`, { signal });
        if (!me.ok) throw new Error();
        const session = await me.json();
        if (signal.aborted) return;
        if (!session.authenticated) return endSession();
        const profile: UserProfile = session.user;
        const ws = await authFetch(`${getApiUrl()}/api/v1/workspaces`, {
          signal,
        });
        if (ws.status === 401 || ws.status === 403) return;
        if (!ws.ok) throw new Error();
        const list: WorkspaceItem[] = await ws.json();
        if (!list.length) throw new Error();
        if (!signal.aborted) {
          setUser(profile);
          setWorkspace(list[0]);
          setAuthChecking(false);
          refreshIfDue();
          document.addEventListener("visibilitychange", refreshIfDue);
          refreshTimer = setInterval(refreshIfDue, 60 * 1000);
        }
      } catch {
        if (!signal.aborted) setAuthError(true);
      }
    };
    init();
    return () => {
      controller.abort();
      if (refreshTimer) clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", refreshIfDue);
      window.removeEventListener("smartdoc-session-ended", endSession);
    };
  }, [router, activeRequest]);

  return { user, workspace, authChecking, authError, handleLogout };
}

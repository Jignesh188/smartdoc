import { useCallback, useEffect, useState } from "react";
import { authFetch, getApiUrl, logoutSession, refreshSession } from "@/lib/auth";
import { cacheKey, clearAllCache, dataCache } from "@/lib/cache";
import { useRouter } from "next/navigation";
import type { UserProfile, WorkspaceItem } from "@/types";

export function useWorkspaceSession(activeRequest: React.RefObject<AbortController | null>) {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([]);
  const [workspace, setWorkspace] = useState<WorkspaceItem | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState(false);

  const handleLogout = useCallback(async () => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    clearAllCache();
    setAuthChecking(true);
    const confirmed = await logoutSession();
    router.replace(confirmed ? "/login" : "/login?logout=unconfirmed");
  }, [router, activeRequest]);

  const selectWorkspace = useCallback((ws: WorkspaceItem) => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setWorkspace(ws);
  }, [activeRequest]);

  const createWorkspace = useCallback(async (name: string, description = ""): Promise<WorkspaceItem> => {
    const cleaned = name.trim();
    if (!cleaned) throw new Error("Workspace name cannot be empty.");
    const res = await authFetch(`${getApiUrl()}/api/v1/workspaces`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: cleaned, description: description.trim() }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : "Could not create workspace.");
    }
    const created: WorkspaceItem = await res.json();
    setWorkspaces((prev) => [...prev, created]);
    selectWorkspace(created);
    return created;
  }, [selectWorkspace]);

  const deleteWorkspace = useCallback(async (id: string): Promise<void> => {
    const res = await authFetch(`${getApiUrl()}/api/v1/workspaces/${encodeURIComponent(id)}`, {
      method: "DELETE",
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : "Could not delete workspace.");
    }
    setWorkspaces((prev) => {
      const next = prev.filter((w) => w.id !== id);
      if (user?.id) {
        dataCache.delete(cacheKey(user.id, "sessions", id));
        dataCache.delete(cacheKey(user.id, "sources", id));
      }
      if (workspace?.id === id) {
        activeRequest.current?.abort();
        activeRequest.current = null;
        setWorkspace(next[0] ?? null);
      }
      return next;
    });
  }, [workspace, activeRequest, user?.id]);

  const deleteAccount = useCallback(async (): Promise<void> => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    const res = await authFetch(`${getApiUrl()}/api/v1/auth/me`, {
      method: "DELETE",
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : "Could not delete account.");
    }
    clearAllCache();
    setAuthChecking(true);
    router.replace("/login");
  }, [router, activeRequest]);

  useEffect(() => {
    const endSession = () => {
      activeRequest.current?.abort();
      activeRequest.current = null;
      clearAllCache();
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
        const me = await authFetch(`${getApiUrl()}/api/v1/auth/session?profile=true&workspaces=true`, { signal });
        if (!me.ok) throw new Error();
        const session = await me.json();
        if (signal.aborted) return;
        if (!session.authenticated) return endSession();
        const profile: UserProfile = session.user;
        const list: WorkspaceItem[] = session.workspaces ?? [];
        // Older API versions return only the profile.
        let more = !session.workspaces || list.length === 100;
        while (more && !signal.aborted) {
          const ws = await authFetch(`${getApiUrl()}/api/v1/workspaces?limit=100&offset=${list.length}`, { signal });
          if (ws.status === 401 || ws.status === 403) return;
          if (!ws.ok) throw new Error();
          const page: WorkspaceItem[] = await ws.json();
          list.push(...page);
          more = page.length === 100;
        }
        if (!signal.aborted) {
          setUser(profile);
          setWorkspaces(list);
          setWorkspace(list[0] ?? null);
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

  return {
    user,
    workspaces,
    workspace,
    authChecking,
    authError,
    handleLogout,
    selectWorkspace,
    createWorkspace,
    deleteWorkspace,
    deleteAccount,
  };
}

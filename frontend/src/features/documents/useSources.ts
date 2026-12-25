import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch, getApiUrl } from "@/lib/auth";
import { CACHE_TTL, cacheKey, dataCache } from "@/lib/cache";
import type { SourceItem, WorkspaceItem } from "@/types";

export function useSources(workspace: WorkspaceItem | null, userId?: string) {
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const workspaceId = workspace?.id;
  const revision = useRef(0);
  const current = useRef(workspaceId);

  const fetchSources = useCallback(async () => {
    if (!workspaceId) return;
    const key = cacheKey(userId, "sources", workspaceId);
    const cached = dataCache.get(key) as SourceItem[] | undefined;
    if (cached) {
      setSources(cached);
      setRefreshFailed(false);
    }
    const start = ++revision.current;
    const list: SourceItem[] = [];
    try {
      for (;;) {
        const params = new URLSearchParams({workspace_id: workspaceId, offset: String(list.length)});
        const res = await authFetch(getApiUrl() + "/api/v1/sources/overview?" + params,
          {signal: AbortSignal.timeout(15000)});
        if (!res.ok) throw new Error();
        const page = await res.json();
        if (!Array.isArray(page.sources) || !page.sources.length) break;
        list.push(...page.sources);
        if (!page.more) break;
      }
      if (revision.current === start) {
        // Replace with authoritative server list so deleted/expired docs on other tabs vanish.
        const sorted = Array.from(new Map(list.map(s => [s.id, s])).values()).sort(
          (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
        );
        dataCache.set(key, sorted, CACHE_TTL.SOURCES_MS);
        setSources(sorted);
        setRefreshFailed(false);
      }
    } catch {
      if (revision.current === start && !cached) setRefreshFailed(true);
    }
  }, [workspaceId, userId]);

  useEffect(() => {
    current.current = workspaceId;
    setSources([]);
    void fetchSources();
    return () => { revision.current++; };
  }, [fetchSources]);

  useEffect(() => {
    const expiry = sources.reduce((date, s) =>
      s.delete_at ? Math.min(date, Date.parse(s.delete_at)) : date, Infinity);
    if (!Number.isFinite(expiry)) return;
    const timer = setTimeout(() => setSources(list => list.filter(s =>
      !s.delete_at || Date.parse(s.delete_at) > Date.now())), Math.max(100, expiry - Date.now() + 100));
    return () => clearTimeout(timer);
  }, [sources]);

  const recovering = sources.some(source => (source.pending_images ?? 0) > 0);
  useEffect(() => {
    if (!recovering) return;
    const timer = setInterval(() => {
      if (!document.hidden) void fetchSources();
    }, 60000);
    return () => clearInterval(timer);
  }, [recovering, fetchSources]);

  const updateSource = useCallback((source: SourceItem) => {
    if (source.workspace_id !== current.current) return;
    setSources(list => {
      const next = [source, ...list.filter(s => s.id !== source.id)];
      dataCache.set(cacheKey(userId, "sources", source.workspace_id), next, CACHE_TTL.SOURCES_MS);
      return next;
    });
  }, [userId]);

  function removeSource(id: string) {
    revision.current++;
    if (workspaceId) {
      dataCache.delete(cacheKey(userId, "sources", workspaceId));
    }
    setSources(list => list.filter(s => s.id !== id));
  }
  return { sources, refreshFailed, fetchSources, updateSource, removeSource };
}

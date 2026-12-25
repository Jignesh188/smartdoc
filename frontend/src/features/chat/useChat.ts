import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch, getApiUrl } from "@/lib/auth";
import { streamAnswer } from "@/lib/chatStream";
import type { ChatTurn, ChatSessionItem, ChatMessageItem, WorkspaceItem } from "@/types";

const THINKING_STATES = [
  "Analyzing your question...",
  "Searching through documents...",
  "Processing information...",
  "Formulating response...",
  "Reviewing sources...",
];

async function loadChatPages<T extends { id: string }>(
  path: string,
  limit: number,
  isCurrent: () => boolean,
): Promise<T[] | null> {
  const rows = new Map<string, T>();
  const url = `${getApiUrl()}/api/v1/chat/${path}${path.includes("?") ? "&" : "?"}limit=${limit}`;
  for (let offset = 0; isCurrent(); offset += limit) {
    const res = await authFetch(`${url}&offset=${offset}`);
    if (!res.ok) throw new Error("Could not load chat history.");
    const page: T[] = await res.json();
    const previousSize = rows.size;
    for (const row of page) rows.set(row.id, row);
    if (page.length < limit) return Array.from(rows.values());
    if (rows.size === previousSize) throw new Error("Repeated chat page.");
  }
  return null;
}

export function useChat(workspace: WorkspaceItem | null,
  activeRequest: React.RefObject<AbortController | null>, showChat: () => void) {
  const sessionRequest = useRef(0);
  const [question, setQuestion] = useState("");
  const [topK, setTopKState] = useState<number>(() => {
    if (typeof window === "undefined") return 6;
    try {
      const saved = Number(window.localStorage.getItem("smartdoc_top_k"));
      return saved >= 1 && saved <= 20 ? saved : 6;
    } catch {
      return 6;
    }
  });
  const setTopK = useCallback((value: number) => {
    setTopKState(value);
    try {
      window.localStorage.setItem("smartdoc_top_k", String(value));
    } catch {
      // Ignore storage errors.
    }
  }, []);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [asking, setAsking] = useState(false);
  const [thinkingState, setThinkingState] = useState(0);

  // Chat history (synced with MongoDB)
  const [chatSessions, setChatSessions] = useState<ChatSessionItem[]>([]);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [sessionListFailed, setSessionListFailed] = useState(false);
  const sessionListRequest = useRef(0);
  const fetchSessions = useCallback(async () => {
    if (!workspace) return;
    const revision = ++sessionListRequest.current;
    try {
      const sessions = await loadChatPages<ChatSessionItem>(
        `sessions?workspace_id=${workspace.id}`,
        100,
        () => revision === sessionListRequest.current,
      );
      if (sessions && revision === sessionListRequest.current) {
        setSessionListFailed(false);
        setChatSessions(sessions);
      }
    } catch {
      if (revision === sessionListRequest.current) setSessionListFailed(true);
    }
  }, [workspace]);

  const handleNewChat = useCallback(() => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    showChat();
    sessionRequest.current++;
    setHistoryFailed(false);
    setAsking(false);
    setLoadingMessages(false);
    setTurns([]);
    setSessionId(null);
    setQuestion("");
  }, [activeRequest, showChat]);

  const loadSession = useCallback(async (session: ChatSessionItem) => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    showChat();
    setSessionId(session.id);
    const revision = ++sessionRequest.current;
    setAsking(false);
    setHistoryFailed(false);
    setTurns([]);
    setLoadingMessages(true);
    try {
      const messages = await loadChatPages<ChatMessageItem>(
        `sessions/${session.id}/messages`,
        200,
        () => revision === sessionRequest.current,
      );
      if (messages && revision === sessionRequest.current) setTurns(messages);
    } catch {
      if (revision === sessionRequest.current) setHistoryFailed(true);
    } finally {
      if (revision === sessionRequest.current) setLoadingMessages(false);
    }
  }, [activeRequest, showChat]);

  useEffect(() => { void fetchSessions(); }, [fetchSessions]);
  useEffect(() => {
    if (!asking) return;
    const interval = setInterval(() => {
      setThinkingState((prev) => (prev + 1) % THINKING_STATES.length);
    }, 2000);
    return () => clearInterval(interval);
  }, [asking]);

  const handleAsk = useCallback(
    async (e?: React.FormEvent, overrideText?: string) => {
      e?.preventDefault();
      const trimmed = (overrideText ?? question).trim();
      if (!trimmed || asking || loadingMessages || historyFailed || !workspace) return;

      setAsking(true);
      setQuestion("");
      setThinkingState(0);

      const userTurn: ChatTurn = {
        id: `u_${Date.now()}`,
        role: "user",
        content: trimmed,
      };
      const loadingTurn: ChatTurn = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: "",
        retrieved_chunks: [],
        isLoading: true,
      };
      const controller = new AbortController();
      activeRequest.current = controller;
      setTurns((prev) => [...prev, userTurn, loadingTurn]);

      try {
        const res = await authFetch(`${getApiUrl()}/api/v1/chat/query`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
          signal: controller.signal,
          body: JSON.stringify({
            workspace_id: workspace.id,
            session_id: sessionId,
            question: trimmed,
            top_k: topK,
          }),
        });
        if (res.status === 401 || res.status === 403) {
          setTurns((prev) => prev.filter((t) => t.id !== loadingTurn.id));
          return;
        }
        const data = await streamAnswer(res, (text) => {
          if (controller.signal.aborted) return;
          setTurns((prev) => prev.map((turn) =>
            turn.id === loadingTurn.id ? { ...turn, content: text, isLoading: false, streaming: true } : turn,
          ));
        }, controller.signal);
        if (controller.signal.aborted) return;
        if (!sessionId) void fetchSessions();
        else setChatSessions(list => {
          const current = list.find(item => item.id === sessionId);
          return current ? [{...current, updated_at: data.assistant_message.created_at},
            ...list.filter(item => item.id !== sessionId)] : list;
        });
        setSessionId(data.session_id);

        setTurns((prev) =>
          prev.map((t) =>
            t.id === loadingTurn.id ? { ...data.assistant_message, renderKey: loadingTurn.id } : t,
          ),
        );
      } catch (err) {
        if (controller.signal.aborted) return;
        setTurns((prev) =>
          prev.map((t) =>
            t.id === loadingTurn.id
              ? {
                  id: `err_${Date.now()}`,
                  role: "assistant",
                  content: `Error: ${err instanceof Error ? err.message : "Query failed"}`,
                  isLoading: false,
                }
              : t,
          ),
        );
      } finally {
        if (activeRequest.current === controller) {
          activeRequest.current = null;
          setAsking(false);
        }
      }
    },
    [question, asking, loadingMessages, historyFailed, workspace, sessionId, topK, fetchSessions, activeRequest],
  );

  function removeSession(id: string, revision: number) {
    sessionListRequest.current++;
    setChatSessions((prev) => prev.filter((s) => s.id !== id));
    if (sessionId === id && revision === sessionRequest.current) handleNewChat();
  }

  const renameSession = useCallback(async (id: string, title: string): Promise<void> => {
    const cleaned = title.trim();
    if (!cleaned) throw new Error("Title cannot be empty.");
    const res = await authFetch(`${getApiUrl()}/api/v1/chat/sessions/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: cleaned }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : "Could not rename conversation.");
    }
    const updated: ChatSessionItem = await res.json();
    setChatSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }, []);

  function removeEvidence(id: string) {
    const codeSplit = /(^ *```[^\n]*\n[\s\S]*?(?:^ *```[ \t]*$|(?![\s\S]))|^ *~~~[^\n]*\n[\s\S]*?(?:^ *~~~[ \t]*$|(?![\s\S]))|`+[^`\n]+`+)/gm;
    setTurns((prev) =>
      prev.map((turn) => {
        const removedIndices = new Set(
          (turn.citations ?? [])
            .filter((c) => c.source_id === id)
            .map((c) => c.index),
        );
        const content =
          removedIndices.size > 0
            ? turn.content
                .split(codeSplit)
                .map((part, i) =>
                  i % 2
                    ? part
                    : part.replace(/\[(\d+)\](?!\()/g, (match, numStr: string) =>
                        removedIndices.has(Number(numStr)) ? "[source removed]" : match,
                      ),
                )
                .join("")
            : turn.content;
        return {
          ...turn,
          content,
          retrieved_chunks: turn.retrieved_chunks?.filter((c) => c.source_id !== id),
          citations: turn.citations?.filter((c) => c.source_id !== id),
        };
      }),
    );
  }

  const stopAsking = useCallback(() => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setAsking(false);
    setTurns((prev) =>
      prev.map((t) =>
        t.isLoading || t.streaming
          ? {
              ...t,
              isLoading: false,
              streaming: false,
              content: t.content || "Generation stopped.",
            }
          : t,
      ),
    );
  }, [activeRequest]);

  return {
    sessionListFailed, fetchSessions, chatSessions, turns, sessionId, loadSession, handleNewChat, handleAsk, stopAsking,
    question, setQuestion, topK, setTopK, asking, historyFailed, loadingMessages,
    thinkingLabel: THINKING_STATES[thinkingState],
    thinkingSteps: THINKING_STATES.slice(0, thinkingState + 1).map((s) => s.replace(/\.\.\.$/, "")),
    removeSession, renameSession, removeEvidence,
    getRevision: () => sessionRequest.current,
  };
}

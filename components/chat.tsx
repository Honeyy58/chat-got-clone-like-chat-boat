"use client";

import * as React from "react";
import { useAuth } from "@clerk/nextjs";
import { useChat } from "@ai-sdk/react";
import { type UIMessage } from "ai";
import { ArrowUp, Bot, Menu, PanelLeftOpen, Square, SquarePen } from "lucide-react";
import { AuthLimitModal } from "@/components/auth-limit-modal";
import { ChatMessage } from "@/components/chat-message";
import { ChatSidebar } from "@/components/chat-sidebar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getMessageText, type ChatSummary } from "@/lib/chat-utils";

interface ActorInfo {
  type: "user" | "guest";
  chatCount: number;
  chatLimit: number | null;
}

function formatErrorMessage(error: Error): string {
  const raw = error.message?.trim();
  if (!raw) return "Something went wrong while generating a response.";
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown; message?: unknown };
      if (typeof parsed.error === "string" && parsed.error.trim()) {
        return parsed.error;
      }
      if (typeof parsed.message === "string" && parsed.message.trim()) {
        return parsed.message;
      }
    } catch {
      // Fall back to the raw error message below.
    }
  }
  return raw;
}

async function parseErrorResponse(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown };
    if (typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
  } catch {
    // Ignore JSON parse errors on non-JSON responses.
  }
  return fallback;
}

function updateChatQueryParam(chatId: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (chatId) {
    url.searchParams.set("chat", chatId);
  } else {
    url.searchParams.delete("chat");
  }
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

function subscribeToDesktopMedia(callback: () => void) {
  const mql = window.matchMedia("(min-width: 768px)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getIsDesktopSnapshot() {
  return window.matchMedia("(min-width: 768px)").matches;
}

function getIsDesktopServerSnapshot() {
  return true;
}

export function Chat() {
  const { userId, isLoaded: isAuthLoaded } = useAuth();
  const isDesktop = React.useSyncExternalStore(
    subscribeToDesktopMedia,
    getIsDesktopSnapshot,
    getIsDesktopServerSnapshot
  );
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = React.useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [chats, setChats] = React.useState<ChatSummary[]>([]);
  const [actorInfo, setActorInfo] = React.useState<ActorInfo>({
    type: "guest",
    chatCount: 0,
    chatLimit: 3,
  });
  const [isAuthModalOpen, setIsAuthModalOpen] = React.useState(false);
  const [chatsFetchedAt, setChatsFetchedAt] = React.useState<number | null>(
    null
  );
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isLoadingChats, setIsLoadingChats] = React.useState(true);
  const [sidebarError, setSidebarError] = React.useState<string | null>(null);
  const [isLoadingChatMessages, setIsLoadingChatMessages] =
    React.useState(false);
  const [chatSession, setChatSession] = React.useState<{
    id: string;
    messages: UIMessage[];
  }>({ id: "draft", messages: [] });

  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const endOfMessagesRef = React.useRef<HTMLDivElement>(null);
  const sidebarToggleBtnRef = React.useRef<HTMLButtonElement>(null);
  const justSubmittedWithEnterRef = React.useRef(false);
  const searchQueryRef = React.useRef(searchQuery);
  const previousUserIdRef = React.useRef<string | null | undefined>(undefined);

  React.useEffect(() => {
    searchQueryRef.current = searchQuery;
  }, [searchQuery]);

  const refreshChats = React.useCallback(
    async (query: string, signal?: AbortSignal) => {
      try {
        const params = query.trim()
          ? `?q=${encodeURIComponent(query.trim())}`
          : "";
        const res = await fetch(`/api/chats${params}`, { signal });
        if (!res.ok) {
          setSidebarError(
            await parseErrorResponse(res, "Could not load saved chats.")
          );
          return;
        }
        const data = (await res.json()) as {
          chats?: ChatSummary[];
          actor?: ActorInfo;
        };
        setChats(Array.isArray(data.chats) ? data.chats : []);
        if (data.actor) {
          setActorInfo(data.actor);
        }
        setChatsFetchedAt(Date.now());
        setSidebarError(null);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setSidebarError("Could not reach the server to load chats.");
      } finally {
        setIsLoadingChats(false);
      }
    },
    []
  );

  const fetchChatMessages = React.useCallback(
    async (chatId: string, signal?: AbortSignal) => {
      setIsLoadingChatMessages(true);
      try {
        const res = await fetch(`/api/chats/${encodeURIComponent(chatId)}`, {
          signal,
        });
        if (!res.ok) {
          if (res.status === 404) {
            updateChatQueryParam(null);
            setChatSession({ id: crypto.randomUUID(), messages: [] });
            return;
          }
          setSidebarError(
            await parseErrorResponse(res, "Could not load chat messages.")
          );
          return;
        }
        const data = (await res.json()) as {
          chat: ChatSummary;
          messages: UIMessage[];
        };
        setChatSession({
          id: data.chat.id,
          messages: Array.isArray(data.messages) ? data.messages : [],
        });
        updateChatQueryParam(data.chat.id);
        setSidebarError(null);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setSidebarError("Could not load chat messages.");
      } finally {
        setIsLoadingChatMessages(false);
      }
    },
    []
  );

  React.useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(window.location.search);
    const initialChatId = params.get("chat");
    const timer = setTimeout(() => {
      if (initialChatId) {
        void fetchChatMessages(initialChatId, controller.signal);
      } else {
        setChatSession({ id: crypto.randomUUID(), messages: [] });
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchChatMessages]);

  React.useEffect(() => {
    const controller = new AbortController();
    const delay = searchQuery.trim() ? 200 : 0;
    const timer = setTimeout(() => {
      void refreshChats(searchQuery, controller.signal);
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [refreshChats, searchQuery]);

  React.useEffect(() => {
    if (!isAuthLoaded) return;
    if (previousUserIdRef.current === undefined) {
      previousUserIdRef.current = userId ?? null;
      return;
    }
    const nextUserId = userId ?? null;
    if (previousUserIdRef.current !== nextUserId) {
      previousUserIdRef.current = nextUserId;
      void refreshChats(searchQueryRef.current);
      if (nextUserId === null) {
        updateChatQueryParam(null);
        const timer = setTimeout(() => {
          setChatSession({ id: crypto.randomUUID(), messages: [] });
        }, 0);
        return () => clearTimeout(timer);
      }
    }
  }, [isAuthLoaded, refreshChats, userId]);

  const { messages, sendMessage, regenerate, stop, status, error, clearError } =
    useChat({
      id: chatSession.id,
      messages: chatSession.messages,
      onFinish: () => {
        if (chatSession.id && chatSession.id !== "draft") {
          updateChatQueryParam(chatSession.id);
        }
        void refreshChats(searchQueryRef.current);
      },
      onError: (err) => {
        if (
          err.message.includes("GUEST_LIMIT_REACHED") ||
          err.message.includes("3 free guest chats")
        ) {
          clearError();
          setIsAuthModalOpen(true);
        }
      },
    });

  const isGenerating = status === "submitted" || status === "streaming";
  const lastMessage = messages.at(-1);
  const showTypingIndicator =
    status === "submitted" ||
    (status === "streaming" &&
      (!lastMessage ||
        lastMessage.role !== "assistant" ||
        getMessageText(lastMessage).length === 0));

  React.useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  const resizeTextareaFallback = React.useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content")) {
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 192)}px`;
  }, []);

  React.useEffect(() => {
    resizeTextareaFallback();
  }, [input, resizeTextareaFallback]);

  const isGuestAtLimit =
    !userId &&
    actorInfo.type === "guest" &&
    actorInfo.chatLimit !== null &&
    actorInfo.chatCount >= actorInfo.chatLimit;

  const isExistingChat = chats.some((c) => c.id === chatSession.id);

  const handleNewChat = React.useCallback(async () => {
    if (isGuestAtLimit) {
      setIsAuthModalOpen(true);
      return;
    }
    if (isGenerating) {
      await stop();
    }
    if (error) clearError();
    setInput("");
    setChatSession({ id: crypto.randomUUID(), messages: [] });
    updateChatQueryParam(null);
    textareaRef.current?.focus();
  }, [clearError, error, isGenerating, isGuestAtLimit, stop]);

  const handleSelectChat = React.useCallback(
    async (chatId: string) => {
      if (chatId === chatSession.id) return;
      if (isGenerating) {
        await stop();
      }
      if (error) clearError();
      await fetchChatMessages(chatId);
    },
    [chatSession.id, clearError, error, fetchChatMessages, isGenerating, stop]
  );

  const handleRenameChat = React.useCallback(
    async (chatId: string, newTitle: string): Promise<boolean> => {
      try {
        const res = await fetch(`/api/chats/${encodeURIComponent(chatId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: newTitle }),
        });
        if (!res.ok) {
          setSidebarError(
            await parseErrorResponse(res, "Could not rename chat.")
          );
          return false;
        }
        const data = (await res.json()) as { chat: ChatSummary };
        setChats((prev) =>
          prev.map((item) => (item.id === chatId ? data.chat : item))
        );
        setSidebarError(null);
        return true;
      } catch {
        setSidebarError("Could not rename chat.");
        return false;
      }
    },
    []
  );

  const handleDeleteChat = React.useCallback(
    async (chatId: string): Promise<boolean> => {
      try {
        const res = await fetch(`/api/chats/${encodeURIComponent(chatId)}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          setSidebarError(
            await parseErrorResponse(res, "Could not delete chat.")
          );
          return false;
        }
        setChats((prev) => prev.filter((item) => item.id !== chatId));
        setActorInfo((prev) => ({
          ...prev,
          chatCount: Math.max(0, prev.chatCount - 1),
        }));
        if (chatId === chatSession.id) {
          if (error) clearError();
          setInput("");
          setChatSession({ id: crypto.randomUUID(), messages: [] });
          updateChatQueryParam(null);
        }
        setSidebarError(null);
        return true;
      } catch {
        setSidebarError("Could not delete chat.");
        return false;
      }
    },
    [chatSession.id, clearError, error]
  );

  const submitMessage = React.useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || isGenerating) return;
    if (isGuestAtLimit && !isExistingChat) {
      setIsAuthModalOpen(true);
      return;
    }
    if (error) clearError();

    let activeId = chatSession.id;
    if (!activeId || activeId === "draft") {
      activeId = crypto.randomUUID();
      setChatSession((prev) => ({ ...prev, id: activeId }));
    }

    void sendMessage({ text: trimmed });
    setInput("");
  }, [
    chatSession.id,
    clearError,
    error,
    input,
    isExistingChat,
    isGenerating,
    isGuestAtLimit,
    sendMessage,
  ]);

  const handleFormSubmit = React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      submitMessage();
    },
    [submitMessage]
  );

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        if (event.nativeEvent.isComposing || event.keyCode === 229) {
          return;
        }
        justSubmittedWithEnterRef.current = true;
        setTimeout(() => {
          justSubmittedWithEnterRef.current = false;
        }, 150);
        event.currentTarget.form?.requestSubmit();
      }
    },
    []
  );

  const handleRegenerate = React.useCallback(
    (messageId: string) => {
      if (isGenerating) return;
      void regenerate({ messageId });
    },
    [isGenerating, regenerate]
  );

  const closeMobileDrawer = React.useCallback(() => {
    setIsMobileDrawerOpen(false);
    requestAnimationFrame(() => {
      sidebarToggleBtnRef.current?.focus();
    });
  }, []);

  const activeChatSummary = chats.find((c) => c.id === chatSession.id);
  const isMainInert = !isDesktop && isMobileDrawerOpen;

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <ChatSidebar
        chats={chats}
        referenceTimestamp={chatsFetchedAt}
        activeChatId={chatSession.id}
        searchQuery={searchQuery}
        isLoading={isLoadingChats}
        errorMessage={sidebarError}
        guestChatCount={actorInfo.chatCount}
        guestChatLimit={userId ? null : actorInfo.chatLimit}
        isDesktop={isDesktop}
        isDesktopOpen={isDesktopSidebarOpen}
        isMobileOpen={isMobileDrawerOpen}
        onCloseMobile={closeMobileDrawer}
        onCloseDesktop={() => setIsDesktopSidebarOpen(false)}
        onSearchChange={setSearchQuery}
        onNewChat={() => void handleNewChat()}
        onSelectChat={(id) => void handleSelectChat(id)}
        onRenameChat={handleRenameChat}
        onDeleteChat={handleDeleteChat}
      />

      <AuthLimitModal
        open={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />

      <div
        inert={isMainInert ? true : undefined}
        className="flex min-w-0 flex-1 flex-col"
      >
        <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3 sm:px-4">
          <div className="flex items-center gap-1">
            {(!isDesktop || !isDesktopSidebarOpen) && (
              <Button
                ref={sidebarToggleBtnRef}
                type="button"
                variant="ghost"
                size="icon"
                aria-controls="chat-sidebar"
                aria-expanded={isDesktop ? isDesktopSidebarOpen : isMobileDrawerOpen}
                aria-label="Open sidebar"
                title="Open sidebar"
                onClick={() => {
                  if (isDesktop) {
                    setIsDesktopSidebarOpen(true);
                  } else {
                    setIsMobileDrawerOpen(true);
                  }
                }}
                className="touch-target rounded-xl"
              >
                {isDesktop ? (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Menu className="h-5 w-5" aria-hidden="true" />
                )}
              </Button>
            )}
          </div>

          <h1 className="min-w-0 truncate text-sm font-semibold tracking-tight">
            {activeChatSummary?.title ?? "ChatGPT Clone"}
          </h1>

          <div className="flex items-center justify-end">
            {(!isDesktop || !isDesktopSidebarOpen) && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => void handleNewChat()}
                aria-label="New chat"
                title="New chat"
                className="touch-target rounded-xl"
              >
                <SquarePen className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-3 py-5 sm:px-4 sm:py-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
            {isLoadingChatMessages ? (
              <div className="flex min-h-[45vh] items-center justify-center text-sm text-muted-foreground">
                Loading conversation...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex min-h-[45vh] flex-col items-center justify-center text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card">
                  <Bot className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-semibold tracking-tight">
                  What can I help with?
                </h2>
                <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
                  Ask a question, paste code, or brainstorm ideas. Press Enter to send or Shift+Enter for a new line.
                </p>
              </div>
            ) : (
              messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  isBusy={isGenerating}
                  onRegenerate={handleRegenerate}
                />
              ))
            )}

            {showTypingIndicator && (
              <div
                className="flex items-center gap-3"
                aria-label="Assistant is typing"
                role="status"
              >
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground"
                  aria-hidden="true"
                >
                  <Bot className="h-4 w-4" />
                </div>
                <div className="flex items-center gap-1.5 py-2">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground" />
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {formatErrorMessage(error)}
              </div>
            )}

            <div ref={endOfMessagesRef} />
          </div>
        </main>

        <div className="shrink-0 border-t border-border bg-background px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
          <form
            onSubmit={handleFormSubmit}
            className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-2xl border border-input bg-card p-2 shadow-xs focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring"
          >
            <label htmlFor="chat-input" className="sr-only">
              Message
            </label>
            <Textarea
              ref={textareaRef}
              id="chat-input"
              value={input}
              onBeforeInput={(e) => {
                const native = e.nativeEvent as InputEvent;
                if (
                  justSubmittedWithEnterRef.current &&
                  (native.inputType === "insertLineBreak" || native.data === "\n")
                ) {
                  e.preventDefault();
                }
              }}
              onChange={(e) => {
                if (justSubmittedWithEnterRef.current && e.target.value === "\n") {
                  e.target.value = "";
                  return;
                }
                setInput(e.target.value);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Message ChatGPT Clone..."
              rows={1}
              className="auto-grow-textarea resize-none border-0 bg-transparent px-2.5 py-2 shadow-none focus-visible:outline-none"
            />
            {isGenerating ? (
              <Button
                type="button"
                size="icon"
                variant="secondary"
                onClick={() => void stop()}
                aria-label="Stop generating"
                className="shrink-0 rounded-xl"
              >
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                disabled={!input.trim()}
                aria-label="Send message"
                className="shrink-0 rounded-xl"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import { Show, SignOutButton, UserButton, useUser } from "@clerk/nextjs";
import Link from "next/link";
import {
  Check,
  LogIn,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Search,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { groupChatsByDate, type ChatSummary } from "@/lib/chat-utils";
import { cn } from "@/lib/utils";

interface ChatSidebarProps {
  chats: ChatSummary[];
  referenceTimestamp: number | null;
  activeChatId: string | null;
  searchQuery: string;
  isLoading: boolean;
  errorMessage: string | null;
  guestChatCount: number;
  guestChatLimit: number | null;
  isDesktop: boolean;
  isDesktopOpen: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onCloseDesktop: () => void;
  onSearchChange: (value: string) => void;
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, newTitle: string) => Promise<boolean>;
  onDeleteChat: (chatId: string) => Promise<boolean>;
}

export function ChatSidebar({
  chats,
  referenceTimestamp,
  activeChatId,
  searchQuery,
  isLoading,
  errorMessage,
  guestChatCount,
  guestChatLimit,
  isDesktop,
  isDesktopOpen,
  isMobileOpen,
  onCloseMobile,
  onCloseDesktop,
  onSearchChange,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
}: ChatSidebarProps) {
  const { user } = useUser();
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draftTitle, setDraftTitle] = React.useState("");
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<ChatSummary | null>(
    null
  );
  const [isDeleting, setIsDeleting] = React.useState(false);

  const deleteDialogRef = React.useRef<HTMLDialogElement>(null);
  const renameInputRef = React.useRef<HTMLInputElement>(null);
  const mobileCloseBtnRef = React.useRef<HTMLButtonElement>(null);

  const groupedChats = React.useMemo(() => {
    if (!referenceTimestamp || chats.length === 0) return [];
    return groupChatsByDate(chats, new Date(referenceTimestamp));
  }, [chats, referenceTimestamp]);

  const isSidebarVisible = isDesktop ? isDesktopOpen : isMobileOpen;

  React.useEffect(() => {
    if (editingId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingId]);

  React.useEffect(() => {
    if (!isDesktop && isMobileOpen) {
      mobileCloseBtnRef.current?.focus();
    }
  }, [isDesktop, isMobileOpen]);

  React.useEffect(() => {
    if (isDesktop || !isMobileOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pendingDelete) {
        onCloseMobile();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isDesktop, isMobileOpen, onCloseMobile, pendingDelete]);

  React.useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (pendingDelete && !dialog.open) {
      dialog.showModal();
    } else if (!pendingDelete && dialog.open) {
      dialog.close();
    }
  }, [pendingDelete]);

  const startRename = (chat: ChatSummary) => {
    setEditingId(chat.id);
    setDraftTitle(chat.title);
  };

  const cancelRename = () => {
    setEditingId(null);
    setDraftTitle("");
  };

  const submitRename = async (chatId: string) => {
    const trimmed = draftTitle.trim();
    if (!trimmed || savingId) {
      cancelRename();
      return;
    }
    setSavingId(chatId);
    const ok = await onRenameChat(chatId, trimmed);
    setSavingId(null);
    if (ok) {
      cancelRename();
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || isDeleting) return;
    setIsDeleting(true);
    const ok = await onDeleteChat(pendingDelete.id);
    setIsDeleting(false);
    if (ok) {
      setPendingDelete(null);
    }
  };

  return (
    <>
      {!isDesktop && isMobileOpen && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] transition-opacity duration-200 md:hidden"
        />
      )}

      <aside
        id="chat-sidebar"
        aria-label="Chat history"
        aria-hidden={!isSidebarVisible}
        inert={!isSidebarVisible ? true : undefined}
        role={!isDesktop && isMobileOpen ? "dialog" : undefined}
        aria-modal={!isDesktop && isMobileOpen ? "true" : undefined}
        className={cn(
          "flex h-dvh shrink-0 flex-col bg-background md:bg-card/50",
          // Mobile slide-over drawer
          "fixed inset-y-0 left-0 z-40 w-[min(18rem,85vw)] border-r border-border shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none",
          isMobileOpen ? "translate-x-0" : "-translate-x-full",
          // Desktop collapsible sidebar
          "md:static md:z-auto md:shadow-none md:translate-x-0 md:transition-[width] md:duration-200 md:ease-out",
          isDesktopOpen
            ? "md:w-72 md:border-r"
            : "md:w-0 md:overflow-hidden md:border-r-0"
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onNewChat();
              if (!isDesktop) onCloseMobile();
            }}
            className="touch-target flex-1 justify-start gap-2 rounded-xl"
          >
            <SquarePen className="h-4 w-4" aria-hidden="true" />
            <span>New chat</span>
          </Button>

          {!isDesktop ? (
            <Button
              ref={mobileCloseBtnRef}
              type="button"
              variant="ghost"
              size="icon"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="touch-target shrink-0 rounded-xl"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onCloseDesktop}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="shrink-0 rounded-xl"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        <div className="shrink-0 border-b border-border p-3">
          <div className="relative">
            <label htmlFor="chat-search" className="sr-only">
              Search chats
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="chat-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search chats..."
              className="h-9 w-full rounded-xl border border-input bg-background pr-8 pl-8 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-1.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <nav aria-label="Saved chats" className="min-h-0 flex-1 overflow-y-auto p-2">
          {errorMessage && (
            <div
              role="alert"
              className="mb-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {errorMessage}
            </div>
          )}

          {isLoading && chats.length === 0 ? (
            <p className="px-2 py-4 text-xs text-muted-foreground">
              Loading chats...
            </p>
          ) : groupedChats.length === 0 ? (
            <p className="px-2 py-4 text-xs text-muted-foreground">
              {searchQuery.trim()
                ? "No matching chats found."
                : "No saved chats yet. Start a conversation."}
            </p>
          ) : (
            <div className="space-y-4">
              {groupedChats.map((group) => (
                <section key={group.label}>
                  <h2 className="px-2 pb-1 text-xs font-medium text-muted-foreground">
                    {group.label}
                  </h2>
                  <ul className="space-y-0.5">
                    {group.chats.map((chat) => {
                      const isActive = chat.id === activeChatId;
                      const isEditing = chat.id === editingId;

                      return (
                        <li
                          key={chat.id}
                          className={cn(
                            "group relative flex items-center gap-1 rounded-lg px-1.5 py-1 transition-colors",
                            isActive
                              ? "bg-accent text-accent-foreground"
                              : "hover:bg-accent/60"
                          )}
                        >
                          {isEditing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void submitRename(chat.id);
                              }}
                              className="flex w-full items-center gap-1"
                            >
                              <label
                                htmlFor={`rename-${chat.id}`}
                                className="sr-only"
                              >
                                Rename chat
                              </label>
                              <input
                                ref={renameInputRef}
                                id={`rename-${chat.id}`}
                                type="text"
                                value={draftTitle}
                                onChange={(e) => setDraftTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Escape") {
                                    e.preventDefault();
                                    cancelRename();
                                  } else if (
                                    e.key === "Enter" &&
                                    (e.nativeEvent.isComposing ||
                                      e.keyCode === 229)
                                  ) {
                                    e.preventDefault();
                                  }
                                }}
                                disabled={savingId === chat.id}
                                className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                              />
                              <button
                                type="submit"
                                disabled={savingId === chat.id}
                                aria-label="Save chat title"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelRename}
                                aria-label="Cancel rename"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectChat(chat.id);
                                  if (!isDesktop) onCloseMobile();
                                }}
                                aria-current={isActive ? "page" : undefined}
                                className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left text-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-ring"
                              >
                                <MessageSquare
                                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                                  aria-hidden="true"
                                />
                                <span className="truncate">{chat.title}</span>
                              </button>

                              <div className="flex shrink-0 items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                                <button
                                  type="button"
                                  onClick={() => startRename(chat)}
                                  aria-label={`Rename ${chat.title}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring"
                                >
                                  <Pencil
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDelete(chat)}
                                  aria-label={`Delete ${chat.title}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-destructive cursor-pointer focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring"
                                >
                                  <Trash2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </nav>

        <div className="shrink-0 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Show when="signed-in">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <UserButton />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {user?.fullName ||
                      user?.firstName ||
                      user?.primaryEmailAddress?.emailAddress ||
                      "Signed in"}
                  </p>
                  {user?.primaryEmailAddress?.emailAddress && (
                    <p className="truncate text-xs text-muted-foreground">
                      {user.primaryEmailAddress.emailAddress}
                    </p>
                  )}
                </div>
              </div>
              <SignOutButton>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Sign out"
                  title="Sign out"
                  className="touch-target shrink-0 text-muted-foreground hover:text-foreground"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </Button>
              </SignOutButton>
            </div>
          </Show>

          <Show when="signed-out">
            <div className="flex flex-col gap-2">
              {guestChatLimit !== null && (
                <p className="text-xs text-muted-foreground">
                  Guest mode: {Math.min(guestChatCount, guestChatLimit)} of{" "}
                  {guestChatLimit} free chats used
                </p>
              )}
              <Link
                href="/sign-in"
                className="touch-target inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-input bg-background px-3 text-sm font-medium shadow-xs hover:bg-accent hover:text-accent-foreground"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Sign in with Google or Email</span>
              </Link>
            </div>
          </Show>
        </div>
      </aside>

      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-chat-title"
        onClose={() => {
          if (!isDeleting) {
            setPendingDelete(null);
          }
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-border bg-card p-5 text-card-foreground shadow-lg"
      >
        <h1 id="delete-chat-title" className="text-base font-semibold">
          Delete chat?
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This will permanently delete{" "}
          <span className="font-medium text-foreground">
            {pendingDelete?.title}
          </span>{" "}
          and all of its messages.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            autoFocus
            disabled={isDeleting}
            onClick={() => setPendingDelete(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isDeleting}
            onClick={() => void confirmDelete()}
          >
            {isDeleting ? "Deleting..." : "Delete"}
          </Button>
        </div>
      </dialog>
    </>
  );
}

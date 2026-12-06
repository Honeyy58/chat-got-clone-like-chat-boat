"use client";

import * as React from "react";
import type { UIMessage } from "ai";
import { Bot, RotateCcw } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { MarkdownContent } from "@/components/markdown-content";
import { Button } from "@/components/ui/button";
import { getMessageText } from "@/lib/chat-utils";

interface ChatMessageProps {
  message: UIMessage;
  isBusy: boolean;
  onRegenerate: (messageId: string) => void;
}

export function ChatMessage({
  message,
  isBusy,
  onRegenerate,
}: ChatMessageProps) {
  const text = getMessageText(message);
  const getText = React.useCallback(() => text, [text]);

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl bg-secondary px-4 py-2.5 text-sm sm:text-[15px] text-secondary-foreground whitespace-pre-wrap break-words">
          {text}
        </div>
      </div>
    );
  }

  if (!text) {
    return null;
  }

  return (
    <article className="flex items-start gap-3">
      <div
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground"
        aria-hidden="true"
      >
        <Bot className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <MarkdownContent content={text} />
        <div className="flex items-center gap-1 text-muted-foreground">
          <CopyButton
            getText={getText}
            ariaLabel="Copy assistant response"
            label="Copy"
            className="text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onRegenerate(message.id)}
            disabled={isBusy}
            aria-label="Regenerate response"
            className="h-7 px-2 text-xs text-muted-foreground hover:text-accent-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Regenerate</span>
          </Button>
        </div>
      </div>
    </article>
  );
}

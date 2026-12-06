"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

interface CopyButtonProps {
  getText: () => string;
  ariaLabel: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
}

export function CopyButton({
  getText,
  ariaLabel,
  label,
  copiedLabel = "Copied",
  className,
}: CopyButtonProps) {
  const [status, setStatus] = React.useState<"idle" | "copied" | "failed">("idle");
  const [announcement, setAnnouncement] = React.useState("");
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAnnouncementRef = React.useRef("");

  React.useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const announce = React.useCallback((message: string) => {
    let next = message;
    if (next === lastAnnouncementRef.current) {
      next = `${next}\u00A0`;
    }
    lastAnnouncementRef.current = next;
    setAnnouncement(next);
  }, []);

  const handleCopy = React.useCallback(async () => {
    const text = getText().trim();
    if (!text) return;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
      announce(copiedLabel);
    } catch {
      setStatus("failed");
      announce("Copy failed");
    }

    timerRef.current = setTimeout(() => {
      setStatus("idle");
      setAnnouncement("");
    }, 2000);
  }, [announce, copiedLabel, getText]);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={ariaLabel}
        className={cn(
          "inline-flex min-h-7 min-w-7 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          className
        )}
      >
        {status === "copied" ? (
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {status === "copied" ? (
          <span>{copiedLabel}</span>
        ) : status === "failed" ? (
          <span>Failed</span>
        ) : label ? (
          <span>{label}</span>
        ) : null}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </span>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AuthLimitModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthLimitModal({ open, onClose }: AuthLimitModalProps) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="guest-limit-title"
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl"
    >
      <div className="flex items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-foreground"
          aria-hidden="true"
        >
          <Lock className="h-5 w-5" />
        </div>
        <div>
          <h1 id="guest-limit-title" className="text-lg font-semibold">
            You&apos;ve used your 3 free chats
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Sign in with Google or your email to start unlimited chats. Your 3
            existing guest chats will stay saved and move to your account.
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onClose}>
          Maybe later
        </Button>
        <Link
          href="/sign-up"
          className="inline-flex h-9 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium shadow-xs hover:bg-accent hover:text-accent-foreground"
        >
          Sign up
        </Link>
        <Link
          href="/sign-in"
          autoFocus
          className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90"
        >
          Continue with Google or Email
        </Link>
      </div>
    </dialog>
  );
}

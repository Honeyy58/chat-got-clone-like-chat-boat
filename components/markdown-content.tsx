"use client";

import * as React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";

function extractLanguage(children: React.ReactNode): string {
  if (!React.isValidElement<{ className?: string }>(children)) {
    return "text";
  }
  const className = children.props.className ?? "";
  const match = /language-([^\s]+)/.exec(className);
  return match?.[1] ?? "text";
}

function CodeBlock({ children }: { children?: React.ReactNode }) {
  const preRef = React.useRef<HTMLPreElement>(null);
  const language = extractLanguage(children);

  const getCodeText = React.useCallback(() => {
    return preRef.current?.innerText ?? "";
  }, []);

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-100">
      <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-3 py-1.5 text-xs text-zinc-400">
        <span className="font-mono lowercase">{language}</span>
        <CopyButton
          getText={getCodeText}
          ariaLabel={`Copy ${language} code`}
          label="Copy"
          className="text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
        />
      </div>
      <pre
        ref={preRef}
        tabIndex={0}
        aria-label={`${language} code snippet`}
        className="overflow-x-auto p-4 text-sm font-mono leading-relaxed [&_code]:rounded-none [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-inherit focus-visible:outline-2 focus-visible:outline-ring"
      >
        {children}
      </pre>
    </div>
  );
}

const markdownComponents: Components = {
  pre({ children }) {
    return <CodeBlock>{children}</CodeBlock>;
  },
  code({ className, children, ...props }) {
    return (
      <code
        className={cn(
          "rounded bg-muted px-1.5 py-0.5 font-mono text-[0.875em]",
          className
        )}
        {...props}
      >
        {children}
      </code>
    );
  },
  a({ href, children, ...props }) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
        {children}
      </a>
    );
  },
  table({ children, ...props }) {
    return (
      <div
        className="my-3 overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label="Table"
      >
        <table {...props}>{children}</table>
      </div>
    );
  },
};

export const MarkdownContent = React.memo(function MarkdownContent({
  content,
}: {
  content: string;
}) {
  return (
    <div className="markdown-body text-sm sm:text-[15px]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

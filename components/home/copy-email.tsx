"use client";

import { useEffect, useRef, useState } from "react";
import { Tooltip } from "@/components/ui/tooltip";
import { copyText } from "@/lib/copy-text";

/** Copies the address: a mailto: link opens the Mail pop-up. Falls back to that only if nothing can be copied. */
export function CopyEmail({ email, href }: { email: string; href: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    if (!(await copyText(email))) {
      window.location.href = href;
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };
  return (
    <Tooltip label={copied ? "It’s on your clipboard" : "Copy my email address"}>
      <button type="button" onClick={copy} onMouseDown={(e) => e.preventDefault()}>
        <span aria-live="polite">{copied ? "Copied" : "Email"}</span>
      </button>
    </Tooltip>
  );
}

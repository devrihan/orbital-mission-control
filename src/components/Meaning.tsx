"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

/** A plain-language reading of the card it sits in. */
export default function Meaning({ children, className = "mt-3" }: { children: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="-my-2 flex items-center gap-1.5 py-2 text-sm text-neutral-300 hover:text-white"
      >
        What does this mean?
        <ChevronDown size={14} aria-hidden className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <p className="mt-3 max-w-prose text-sm leading-relaxed text-neutral-200">{children}</p>}
    </div>
  );
}

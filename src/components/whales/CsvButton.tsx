"use client";

import { Download } from "lucide-react";

/** Downloads the given rows as a CSV file (built in the browser, nothing is sent anywhere). */
export function CsvButton({ rows, file, label }: { rows: (string | number)[][]; file: string; label: string }) {
  const download = () => {
    const cell = (v: string | number) => {
      const s = String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const text = rows.map((r) => r.map(cell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <button type="button" onClick={download} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg/40 px-3 py-1 text-[12.5px] font-medium text-[var(--body-strong)] transition-colors hover:border-sky-400/60 hover:text-text">
      <Download className="size-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}

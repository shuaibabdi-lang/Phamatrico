"use client";

/** Download rows as CSV: every value double-quoted, quotes doubled, CRLF line ends. */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const q = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const text = [header, ...rows].map((r) => r.map(q).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

export function CsvButton({ filename, header, rows, label = "Export CSV" }: {
  filename: string; header: string[]; rows: (string | number | null | undefined)[][]; label?: string;
}) {
  return <button type="button" className="btn" onClick={() => downloadCsv(filename, header, rows)}>{label}</button>;
}

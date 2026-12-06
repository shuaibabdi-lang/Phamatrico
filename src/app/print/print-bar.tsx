"use client";

export function PrintBar() {
  return (
    <div className="no-print mx-auto mb-4 flex w-[210mm] max-w-full justify-end gap-2">
      <button className="btn" onClick={() => window.close()}>Close</button>
      <button className="btn btn-primary" onClick={() => window.print()}>Print / Save as PDF</button>
    </div>
  );
}

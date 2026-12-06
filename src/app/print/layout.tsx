import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PrintBar } from "./print-bar";

/* Printable documents: A4, no app shell. */
export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  if (!(await getCurrentUser())) redirect("/login");
  return (
    <div className="min-h-screen bg-neutral-200 py-6 print:bg-white print:py-0" data-theme="light">
      <PrintBar />
      <div className="mx-auto w-[210mm] max-w-full bg-white p-[10mm] text-[12px] text-black shadow-lg print:w-auto print:p-0 print:shadow-none">
        {children}
      </div>
      <style>{`@page { size: A4; margin: 8mm; }`}</style>
    </div>
  );
}

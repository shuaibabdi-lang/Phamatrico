import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "./form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; welcome?: string }> }) {
  const { token, welcome } = await searchParams;
  if (!token) {
    return (
      <div className="card card-pad space-y-4 p-8">
        <h1 className="text-2xl font-bold">Reset link missing</h1>
        <p className="text-muted">Open the link from your email again, or ask for a new one.</p>
        <Link href="/forgot-password" className="btn btn-primary w-full">Ask for a new link</Link>
      </div>
    );
  }
  return <ResetForm token={token} welcome={welcome === "1"} />;
}

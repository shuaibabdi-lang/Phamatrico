import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requirePlatform } from "@/lib/auth";
import { DialogProvider } from "@/components/dialogs";

export const metadata: Metadata = { title: { default: "Platform console", template: "%s · Phamatrico Platform" } };

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePlatform();
  return (
    <DialogProvider username={user.display}>
      <div className="min-h-screen">
        <header className="flex items-center gap-4 bg-side px-6 py-3 text-side-ink">
          <Link href="/platform" className="flex items-center gap-2.5">
            <Image src="/brand/phamatrico-symbol.svg" alt="" width={32} height={32} className="h-8 w-8" />
            <span className="font-bold text-white">Phamatrico</span>
            <span className="rounded-full bg-mint/15 px-2 py-0.5 text-xs font-semibold text-mint">Platform console</span>
          </Link>
          <nav className="ml-6 flex gap-4 text-sm">
            <Link href="/platform" className="hover:text-white">Pharmacies</Link>
            <Link href="/platform/new" className="hover:text-white">Add pharmacy</Link>
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <span className="hidden sm:inline">{user.email}</span>
            <Link href="/" className="rounded-lg border border-white/20 px-3 py-1.5 font-semibold text-white hover:bg-white/10">Back to my pharmacy</Link>
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 md:p-6">{children}</main>
      </div>
    </DialogProvider>
  );
}

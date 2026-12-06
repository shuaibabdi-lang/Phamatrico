import Image from "next/image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-side p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#a0704f]/35 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-[28rem] w-[28rem] rounded-full bg-[#6b4632]/60 blur-3xl" />
        <Image src="/brand/phamatrico-logo-dark.svg" alt="Phamatrico" width={300} height={75} className="relative -ml-4 h-auto w-72" priority />
        <div className="relative max-w-md">
          <h1 className="text-4xl font-bold leading-tight">Run your pharmacy from anywhere.</h1>
          <p className="mt-4 text-base text-side-ink">
            Stock by batch and expiry, invoices and credit control, supplier purchases, cashbook and expenses, all in one cloud workspace for your team.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-side-ink">
            {["Oldest batch first, never past expiry", "Average cost and price formula on every receipt", "Roles, access hours and verified posting"].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-mint/20 text-xs font-bold text-mint">+</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-side-ink/70">© {new Date().getFullYear()} Phamatrico · Cloud Pharmacy Management</p>
      </aside>
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <Image src="/brand/phamatrico-logo.svg" alt="Phamatrico" width={240} height={60} className="mb-8 h-auto w-56 lg:hidden" priority />
          {children}
        </div>
      </main>
    </div>
  );
}

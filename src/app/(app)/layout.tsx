import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { can, getCurrentUser } from "@/lib/auth";
import { getCompany } from "@/lib/company";
import { GROUPS, SCREENS } from "@/lib/permissions";
import { Shell, type NavGroup } from "@/components/shell";
import { DialogProvider } from "@/components/dialogs";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const company = await getCompany(user.orgId);
  const visible = SCREENS.filter((s) => can(user, s.key));
  const nav: NavGroup[] = GROUPS.filter((g) => g !== "Setups")
    .map((group) => ({ group, items: visible.filter((s) => s.group === group) }))
    .filter((g) => g.items.length);
  const setups = visible.filter((s) => s.group === "Setups");
  const theme = (await cookies()).get("pm_theme")?.value === "dark" ? "dark" : "light";
  return (
    <DialogProvider username={user.display}>
      <Shell nav={nav} setups={setups} user={{ display: user.display, email: user.email, role: user.roleName, platform: user.platformAdmin }} company={company.name} theme={theme}>
        {children}
      </Shell>
    </DialogProvider>
  );
}

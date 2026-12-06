import { redirect } from "next/navigation";
import { firstScreen, getCurrentUser } from "@/lib/auth";

export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? firstScreen(user) : "/login");
}

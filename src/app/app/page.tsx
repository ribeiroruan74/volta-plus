import { redirect } from "next/navigation";
import { getMemberships, getUser } from "@/lib/org-context";

/** /app → última organização usada, primeira disponível ou onboarding. */
export default async function Page() {
  const u = await getUser();
  if (!u) redirect("/entrar");
  const memberships = await getMemberships();
  if (memberships.length === 0) redirect(u.profile?.is_platform_admin ? "/admin" : "/onboarding");
  const last = memberships.find((m) => m.org.id === u.profile?.last_organization_id) ?? memberships[0];
  redirect(`/app/${last.org.slug}`);
}

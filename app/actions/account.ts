"use server";

import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { deleteAccountData } from "@/lib/account";

/**
 * Clear the session without letting Auth.js build a redirect URL from
 * AUTH_URL/NEXTAUTH_URL (stale deployment env vars once redirected sign-out to
 * the retired price-trail domain). The explicit same-origin redirect keeps
 * the user on the current PriceTracked site.
 */
export async function signOutAction(): Promise<void> {
  await signOut({ redirect: false });
  redirect("/");
}

export async function deleteAccountAction(): Promise<void> {
  const session = await auth();
  if (session?.user?.id) {
    await deleteAccountData(session.user.id);
  }
  await signOut({ redirect: false });
  redirect("/");
}

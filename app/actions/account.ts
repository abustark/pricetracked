"use server";

import { auth, signOut } from "@/auth";
import { deleteAccountData } from "@/lib/account";

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}

export async function deleteAccountAction(): Promise<void> {
  const session = await auth();
  if (session?.user?.id) {
    await deleteAccountData(session.user.id);
  }
  await signOut({ redirectTo: "/" });
}

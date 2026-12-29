"use server";

import { redirect } from "next/navigation";
import { destroySession } from "@/lib/auth/session";
import { sanitizeSignOutRedirect } from "@/lib/auth/return-to";

export async function signOut(formData?: FormData) {
  const returnToValue = formData?.get("returnTo");
  const target = sanitizeSignOutRedirect(typeof returnToValue === "string" ? returnToValue : null);
  await destroySession();
  redirect(target);
}

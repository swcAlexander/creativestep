"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession } from "@/lib/auth/session";
import { clearSignInFailures, recordSignInFailure, signInRateLimitKey, signInRateLimitStatus } from "@/lib/auth/rate-limit";

const DUMMY_PASSWORD_HASH = `scrypt$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(64).toString("base64url")}`;

export async function signIn(formData: FormData) {
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");

  if (typeof emailValue !== "string" || typeof passwordValue !== "string" || passwordValue.length === 0) {
    redirect("/login?error=credentials");
  }

  const email = emailValue.trim().toLowerCase();
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || passwordValue.length > 1024) {
    redirect("/login?error=credentials");
  }

  const rateKey = signInRateLimitKey(email);
  const limit = signInRateLimitStatus(rateKey);
  if (!limit.allowed) redirect("/login?error=throttled");

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, disabledAt: true },
  });

  const passwordMatches = await verifyPassword(passwordValue, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || user.disabledAt || !passwordMatches) {
    recordSignInFailure(rateKey);
    redirect("/login?error=credentials");
  }

  clearSignInFailures(rateKey);
  await createSession(user.id);
  redirect("/points");
}

export async function signOut() {
  await destroySession();
  redirect("/");
}

"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession } from "@/lib/auth/session";
import { clearSignInFailures, recordSignInFailure, signInRateLimitKey, signInRateLimitStatus } from "@/lib/auth/rate-limit";
import { sanitizeReturnTo, sanitizeSignOutRedirect } from "@/lib/auth/return-to";

const DUMMY_PASSWORD_HASH = `scrypt$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(64).toString("base64url")}`;

function loginErrorUrl(error: "credentials" | "throttled", nextPath: string) {
  return nextPath === "/" ? `/login?error=${error}` : `/login?error=${error}&next=${encodeURIComponent(nextPath)}`;
}

export async function signIn(formData: FormData) {
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");
  const nextValue = formData.get("next");
  const nextPath = sanitizeReturnTo(typeof nextValue === "string" ? nextValue : null, "/");

  if (typeof emailValue !== "string" || typeof passwordValue !== "string" || passwordValue.length === 0) {
    redirect(loginErrorUrl("credentials", nextPath));
  }

  const email = emailValue.trim().toLowerCase();
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || passwordValue.length > 1024) {
    redirect(loginErrorUrl("credentials", nextPath));
  }

  const rateKey = signInRateLimitKey(email);
  const limit = signInRateLimitStatus(rateKey);
  if (!limit.allowed) redirect(loginErrorUrl("throttled", nextPath));

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, disabledAt: true },
  });

  const passwordMatches = await verifyPassword(passwordValue, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || user.disabledAt || !passwordMatches) {
    recordSignInFailure(rateKey);
    redirect(loginErrorUrl("credentials", nextPath));
  }

  clearSignInFailures(rateKey);
  await createSession(user.id);
  redirect(nextPath);
}

export async function signOut(formData?: FormData) {
  const returnToValue = formData?.get("returnTo");
  const target = sanitizeSignOutRedirect(typeof returnToValue === "string" ? returnToValue : null);
  await destroySession();
  redirect(target);
}

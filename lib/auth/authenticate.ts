import "server-only";

import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { clearSignInFailures, recordSignInFailure, signInRateLimitKey, signInRateLimitStatus } from "@/lib/auth/rate-limit";
import { sanitizeReturnTo } from "@/lib/auth/return-to";

const DUMMY_PASSWORD_HASH = `scrypt$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(64).toString("base64url")}`;

export function loginErrorUrl(error: "credentials" | "throttled", nextPath: string) {
  return nextPath === "/" ? `/login?error=${error}` : `/login?error=${error}&next=${encodeURIComponent(nextPath)}`;
}

export async function authenticateFormData(formData: FormData): Promise<{ ok: true; redirectTo: string } | { ok: false; redirectTo: string }> {
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");
  const nextValue = formData.get("next");
  const nextPath = sanitizeReturnTo(typeof nextValue === "string" ? nextValue : null, "/");

  if (typeof emailValue !== "string" || typeof passwordValue !== "string" || passwordValue.length === 0) {
    return { ok: false, redirectTo: loginErrorUrl("credentials", nextPath) };
  }

  const email = emailValue.trim().toLowerCase();
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || passwordValue.length > 1024) {
    return { ok: false, redirectTo: loginErrorUrl("credentials", nextPath) };
  }

  const rateKey = signInRateLimitKey(email);
  const limit = signInRateLimitStatus(rateKey);
  if (!limit.allowed) {
    return { ok: false, redirectTo: loginErrorUrl("throttled", nextPath) };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, disabledAt: true },
  });

  const passwordMatches = await verifyPassword(passwordValue, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || user.disabledAt || !passwordMatches) {
    recordSignInFailure(rateKey);
    return { ok: false, redirectTo: loginErrorUrl("credentials", nextPath) };
  }

  clearSignInFailures(rateKey);
  await createSession(user.id);
  return { ok: true, redirectTo: nextPath };
}

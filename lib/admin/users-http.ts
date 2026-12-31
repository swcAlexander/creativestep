import type { UserRole } from "@/generated/prisma/client";

export type AdminRole = UserRole;

export async function readUserJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function parseNewAdmin(body: Record<string, unknown>) {
  const allowed = new Set(["email", "role", "firstName", "lastName", "birthYear", "password"]);
  if (Object.keys(body).some((key) => !allowed.has(key))) return null;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body.role;
  const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
  const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
  const birthYear = body.birthYear;
  const password = body.password;
  const currentYear = new Date().getFullYear();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) return null;
  if (role !== "USER" && role !== "ADMIN" && role !== "SUPER_ADMIN") return null;
  if (!firstName || firstName.length > 100 || !lastName || lastName.length > 100) return null;
  if (typeof birthYear !== "number" || !Number.isInteger(birthYear) || birthYear < 1900 || birthYear > currentYear) return null;
  if (typeof password !== "string" || password.length < 14 || password.length > 1024) return null;
  return { email, role: role as AdminRole, firstName, lastName, birthYear, password };
}

export function parseAdminUpdate(body: Record<string, unknown>) {
  if (Object.keys(body).some((key) => !["email", "role", "firstName", "lastName", "birthYear"].includes(key))) return null;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body.role;
  const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
  const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
  const birthYear = body.birthYear;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) return null;
  if (role !== "USER" && role !== "ADMIN" && role !== "SUPER_ADMIN") return null;
  if (!firstName || firstName.length > 100 || !lastName || lastName.length > 100) return null;
  if (typeof birthYear !== "number" || !Number.isInteger(birthYear) || birthYear < 1900 || birthYear > new Date().getFullYear()) return null;
  return { email, role: role as AdminRole, firstName, lastName, birthYear };
}

export function parsePassword(body: Record<string, unknown>) {
  if (Object.keys(body).some((key) => key !== "password")) return null;
  const password = body.password;
  return typeof password === "string" && password.length >= 14 && password.length <= 1024 ? password : null;
}

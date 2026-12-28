import { config } from "dotenv";

config({ path: [".env"] });

if (!process.env["DATABASE_URL"]) {
  console.error("DATABASE_URL is empty in .env. Add the pooled Neon connection URL.");
  process.exitCode = 1;
} else {
  const { prisma } = await import("../lib/prisma");

  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log("Neon PostgreSQL connection OK (read-only SELECT 1).");
  } catch (error) {
    const details = error instanceof Error ? error : undefined;
    const event = error && typeof error === "object" ? error as { message?: unknown; type?: unknown; error?: unknown; code?: unknown } : undefined;
    const nestedError = event?.error && typeof event.error === "object" ? event.error as { message?: unknown; code?: unknown } : undefined;
    const rawMessage = details?.message ?? nestedError?.message ?? event?.message ?? String(error);
    const message = typeof rawMessage === "string" ? rawMessage : String(rawMessage);
    const codeValue = details && "code" in details ? details.code : nestedError?.code ?? event?.code;
    const code = typeof codeValue === "string" ? ` (${codeValue})` : "";
    const type = typeof event?.type === "string" ? ` [${event.type}]` : "";
    const safeMessage = message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[connection string]").trim()
      || "The TLS/socket connection failed without details. If your network uses a trusted system certificate, retry with NODE_OPTIONS=--use-system-ca.";
    console.error(`Neon PostgreSQL connection failed${code}${type}: ${safeMessage}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}


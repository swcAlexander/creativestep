import { config } from "dotenv";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { hashPassword } from "../lib/auth/password-crypto";

config({ path: [".env"] });

function promptHidden(label: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Run this command in an interactive terminal so the password can be entered without echo.");
  }

  return new Promise((resolve, reject) => {
    let value = "";
    stdout.write(label);
    stdin.setRawMode(true);
    stdin.resume();

    const finish = (error?: Error) => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };

    const onData = (chunk: Buffer) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\u0003") {
          finish(new Error("Bootstrap cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
        if (character === "\u007f" || character === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        if (character >= " ") value += character;
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  const sessionSecret = process.env["SESSION_SECRET"];
  if (!sessionSecret || Buffer.byteLength(sessionSecret, "utf8") < 32) {
    throw new Error("SESSION_SECRET must be set in .env and contain at least 32 bytes before bootstrapping.");
  }

  const reader = createInterface({ input: stdin, output: stdout });
  const email = (await reader.question("Super-admin email: ")).trim().toLowerCase();
  const firstName = (await reader.question("Member first name: ")).trim();
  const lastName = (await reader.question("Member last name: ")).trim();
  const birthYearText = (await reader.question("Member birth year: ")).trim();
  reader.close();

  const birthYear = Number(birthYearText);
  const currentYear = new Date().getFullYear();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) throw new Error("Email is invalid.");
  if (!firstName || firstName.length > 100 || !lastName || lastName.length > 100) throw new Error("Names must contain 1–100 characters.");
  if (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > currentYear) throw new Error("Birth year is invalid.");

  const password = await promptHidden("Password (min 14 characters): ");
  const confirmation = await promptHidden("Confirm password: ");
  if (password.length < 14 || password.length > 1024 || password !== confirmation) throw new Error("Password length or confirmation is invalid.");

  const passwordHash = await hashPassword(password);
  const { prisma } = await import("../lib/prisma");
  try {
    await prisma.$transaction(async (tx) => {
      if (await tx.user.count() !== 0) throw new Error("Bootstrap stopped: a user already exists.");

      const member = await tx.member.create({ data: { firstName, lastName, birthYear } });
      const user = await tx.user.create({
        data: { email, passwordHash, role: "SUPER_ADMIN", memberId: member.id },
        select: { id: true, email: true, role: true, memberId: true },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          action: "SUPER_ADMIN_BOOTSTRAPPED",
          targetType: "User",
          targetId: user.id,
          after: { email: user.email, role: user.role, memberId: user.memberId },
        },
      });
    }, { isolationLevel: "Serializable" });
    console.log("Initial SUPER_ADMIN, linked Member profile, and bootstrap audit record created.");
  } finally {
    await prisma.$disconnect();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Bootstrap failed.");
  process.exitCode = 1;
}

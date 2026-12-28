import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";

config({ path: [".env"] });
const { prisma } = await import("../lib/prisma");
const { WriteError } = await import("../lib/points/write");
const { createAdminUserWrite, resetAdminUserPasswordWrite, setAdminUserActiveWrite, updateAdminUserWrite } = await import("../lib/admin/users");
const { hashPassword, verifyPassword } = await import("../lib/auth/password-crypto");
const rollbackMarker = new Error("ROLLBACK_ADMIN_USER_FIXTURE");

try {
  await prisma.$transaction(async (tx) => {
    const actor = await tx.user.findFirst({ where: { role: "SUPER_ADMIN", disabledAt: null }, select: { id: true, email: true } });
    assert.ok(actor, "An active SUPER_ADMIN is required for this integration check.");

    const suffix = randomUUID().slice(0, 8);
    const password = `Temporary-Test-${suffix}!`;
    const input = {
      email: `admin-test-${suffix}@example.invalid`,
      role: "ADMIN" as const,
      firstName: "Test",
      lastName: `Admin ${suffix}`,
      birthYear: 2000,
      password,
      passwordHash: await hashPassword(password),
    };
    const createKey = `test-user-create-${suffix}`;
    const created = await createAdminUserWrite(tx, actor.id, createKey, input);
    const replayedCreate = await createAdminUserWrite(tx, actor.id, createKey, input);
    assert.equal(created.status, 201);
    assert.equal(replayedCreate.replayed, true);

    const userValue = created.body["user"] as { id: string; member: { id: string } };
    const userId = userValue.id;
    const linkedMemberCount = await tx.member.count({ where: { user: { is: { id: userId } } } });
    assert.equal(linkedMemberCount, 1, "New admin must have one linked Member profile.");

    const updatedEmail = `role-test-${suffix}@example.invalid`;
    const updated = await updateAdminUserWrite(tx, actor.id, `test-user-update-${suffix}`, userId, { email: updatedEmail, role: "SUPER_ADMIN" });
    assert.equal(updated.status, 200);

    const newPassword = `Temporary-Reset-${suffix}!`;
    const passwordKey = `test-password-${suffix}`;
    await resetAdminUserPasswordWrite(tx, actor.id, passwordKey, userId, newPassword, await hashPassword(newPassword));
    const replayedPassword = await resetAdminUserPasswordWrite(tx, actor.id, passwordKey, userId, newPassword, await hashPassword(newPassword));
    assert.equal(replayedPassword.replayed, true, "Password retry with the same key and password must replay.");
    await assert.rejects(
      resetAdminUserPasswordWrite(tx, actor.id, passwordKey, userId, "Different-Password-98!", await hashPassword("Different-Password-98!")),
      (error: unknown) => error instanceof WriteError && error.status === 409,
    );

    const currentPasswordHash = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
    assert.equal(await verifyPassword(newPassword, currentPasswordHash.passwordHash), true);
    assert.equal(await verifyPassword("Different-Password-98!", currentPasswordHash.passwordHash), false);

    await setAdminUserActiveWrite(tx, actor.id, `test-user-disable-${suffix}`, userId, false);
    await setAdminUserActiveWrite(tx, actor.id, `test-user-enable-${suffix}`, userId, true);
    await updateAdminUserWrite(tx, actor.id, `test-user-demote-${suffix}`, userId, { email: updatedEmail, role: "ADMIN" });

    await assert.rejects(
      updateAdminUserWrite(tx, userId, `test-last-role-${suffix}`, actor.id, { email: actor.email, role: "ADMIN" }),
      (error: unknown) => error instanceof WriteError && error.status === 409,
      "The last active SUPER_ADMIN cannot be demoted.",
    );
    await assert.rejects(
      setAdminUserActiveWrite(tx, userId, `test-last-disable-${suffix}`, actor.id, false),
      (error: unknown) => error instanceof WriteError && error.status === 409,
      "The last active SUPER_ADMIN cannot be deactivated.",
    );

    const events = await tx.auditLog.findMany({ where: { actorUserId: actor.id, targetId: userId }, select: { action: true, after: true } });
    assert.equal(events.length, 6, "Create, update, reset, disable, enable, and role change must be audited.");
    assert.equal(JSON.stringify(events).includes(password), false, "Password must not appear in audit data.");
    assert.equal(JSON.stringify(events).includes(newPassword), false, "Reset password must not appear in audit data.");

    throw rollbackMarker;
  }, { isolationLevel: "Serializable", maxWait: 15_000, timeout: 90_000 });
} catch (error) {
  if (error !== rollbackMarker) throw error;
  console.log("Admin-user integration checks passed; all temporary user, member, and audit rows were rolled back.");
} finally {
  await prisma.$disconnect();
}

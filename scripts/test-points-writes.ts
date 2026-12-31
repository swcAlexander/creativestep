import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";

config({ path: [".env"] });
const { prisma } = await import("../lib/prisma");
const { PointsWriteError, createMemberWrite, createPointOperationWrite, setMemberActiveWrite, updateMemberWrite } = await import("../lib/points/write");
const rollbackMarker = new Error("ROLLBACK_TEST_FIXTURE");

try {
  await prisma.$transaction(async (tx) => {
    const actor = await tx.user.findFirst({ where: { role: "SUPER_ADMIN", disabledAt: null }, select: { id: true } });
    assert.ok(actor, "An active SUPER_ADMIN is required for this integration check.");

    const suffix = randomUUID().slice(0, 8);
    const createKey = `test-create-${suffix}`;
    const input = { firstName: "Test", lastName: `Member ${suffix}`, birthYear: 2000 };
    const created = await createMemberWrite(tx, actor.id, createKey, input);
    const replayedCreate = await createMemberWrite(tx, actor.id, createKey, input);
    assert.equal(created.status, 201);
    assert.equal(replayedCreate.replayed, true, "Repeated request must replay the original result.");
    assert.equal(await tx.member.count({ where: { lastName: input.lastName } }), 1, "Idempotent create must not duplicate a member.");
    await assert.rejects(
      createMemberWrite(tx, actor.id, createKey, { ...input, firstName: "Different" }),
      (error: unknown) => error instanceof PointsWriteError && error.status === 409,
      "Reusing a key with a different payload must conflict.",
    );

    const memberValue = created.body["member"] as { id: string };
    const memberId = memberValue.id;
    await updateMemberWrite(tx, actor.id, `test-edit-${suffix}`, memberId, { firstName: "Updated" });
    const deactivateKey = `test-off-${suffix}`;
    await setMemberActiveWrite(tx, actor.id, deactivateKey, memberId, false);
    assert.equal((await setMemberActiveWrite(tx, actor.id, deactivateKey, memberId, false)).replayed, true);
    await setMemberActiveWrite(tx, actor.id, `test-on-${suffix}`, memberId, true);

    const operationDate = new Date("2026-12-28T00:00:00.000Z");
    const award = { type: "AWARD", amount: 12, occurredAt: operationDate, description: "Temporary integration fixture" } as const;
    const awardKey = `test-award-${suffix}`;
    const awarded = await createPointOperationWrite(tx, actor.id, awardKey, memberId, award);
    const replayedAward = await createPointOperationWrite(tx, actor.id, awardKey, memberId, award);
    assert.equal(awarded.status, 201);
    assert.equal(replayedAward.replayed, true, "Repeated point request must replay the original result.");

    await createPointOperationWrite(tx, actor.id, `test-deduct-${suffix}`, memberId, {
      type: "DEDUCT", amount: 3, occurredAt: operationDate, description: "Temporary integration fixture deduction",
    });
    await assert.rejects(
      createPointOperationWrite(tx, actor.id, `test-deduct-zero-${suffix}`, memberId, {
        type: "DEDUCT", amount: 0, occurredAt: operationDate, description: "Invalid zero deduction check",
      }),
      (error: unknown) => error instanceof PointsWriteError && error.status === 400,
    );
    await assert.rejects(
      createPointOperationWrite(tx, actor.id, `test-deduct-negative-${suffix}`, memberId, {
        type: "DEDUCT", amount: -3, occurredAt: operationDate, description: "Invalid negative deduction check",
      }),
      (error: unknown) => error instanceof PointsWriteError && error.status === 400,
    );
    await createPointOperationWrite(tx, actor.id, `test-deduct-to-zero-${suffix}`, memberId, {
      type: "DEDUCT", amount: 9, occurredAt: operationDate, description: "Temporary integration fixture deduction to zero",
    });
    assert.equal(
      (await tx.pointEntry.aggregate({ where: { memberId }, _sum: { amount: true } }))._sum.amount,
      0,
      "Deduction must be allowed when the balance reaches zero.",
    );
    await createPointOperationWrite(tx, actor.id, `test-low-${suffix}`, memberId, {
      type: "DEDUCT", amount: 10, occurredAt: operationDate, description: "Temporary integration fixture deduction below zero",
    });
    assert.equal(
      (await tx.pointEntry.aggregate({ where: { memberId }, _sum: { amount: true } }))._sum.amount,
      -10,
      "Deduction must be allowed when the current balance is negative.",
    );
    await createPointOperationWrite(tx, actor.id, `test-correct-${suffix}`, memberId, {
      type: "CORRECT", balance: -4, occurredAt: operationDate, description: "Temporary integration fixture negative balance correction",
    });

    const entries = await tx.pointEntry.findMany({ where: { memberId }, select: { id: true, amount: true } });
    assert.equal(entries.length, 5, "Replayed requests must not create additional point entries.");
    assert.equal(entries.reduce((total, entry) => total + entry.amount, 0), -4, "Award, deductions, and correction must preserve the negative balance.");
    assert.equal(await tx.auditLog.count({ where: { actorUserId: actor.id, targetType: "Member", targetId: memberId } }), 4);
    assert.equal(await tx.auditLog.count({ where: { actorUserId: actor.id, targetType: "PointEntry", targetId: { in: entries.map((entry) => entry.id) } } }), 5);

    throw rollbackMarker;
  }, { isolationLevel: "Serializable", maxWait: 15_000, timeout: 90_000 });
} catch (error) {
  if (error !== rollbackMarker) throw error;
  console.log("Write integration checks passed; all temporary member, point, and audit rows were rolled back.");
} finally {
  await prisma.$disconnect();
}

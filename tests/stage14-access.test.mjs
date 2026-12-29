import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { authorizeSitePageAdmin } from "../lib/admin/site-page-http.ts";

// A synthetic URL is only needed to construct the Prisma client module. Tests inject
// delegates and never ask Prisma to connect or execute a database operation.
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/test";
process.env.SESSION_SECRET = "stage14-test-only-secret-with-more-than-32-bytes";
const { createMediaAssetWrite, getActiveMediaAsset, updateAboutPageWrite } = await import("../lib/admin/site-page.ts");

function user(role) {
  return { id: "user-1", email: "test@example.com", role, disabledAt: null };
}

test("SUPER_ADMIN can access the About editor guard", async () => {
  const auth = await authorizeSitePageAdmin(async () => user("SUPER_ADMIN"));
  assert.equal(auth.user?.role, "SUPER_ADMIN");
  assert.equal(auth.response, null);
});

test("ADMIN is denied by the About editor guard", async () => {
  const auth = await authorizeSitePageAdmin(async () => user("ADMIN"));
  assert.equal(auth.user, null);
  assert.equal(auth.response?.status, 403);
});

function mediaAssetReader(asset, links) {
  return {
    async findFirst(args) {
      assert.deepEqual(args.where, { id: "media-a", archivedAt: null });
      assert.deepEqual(args.select.sitePages.where, { archivedAt: null });
      if (!asset || asset.archivedAt !== null) return null;
      return {
        id: asset.id,
        storageKey: asset.storageKey,
        sitePages: links.filter((link) => link.archivedAt === null),
      };
    },
  };
}

test("getActiveMediaAsset does not make an asset public when all links are archived", async () => {
  const asset = { id: "media-a", storageKey: "media/key.jpg", archivedAt: null };
  const result = await getActiveMediaAsset("media-a", mediaAssetReader(asset, [
    { sitePageId: "about", archivedAt: new Date("2026-12-01T00:00:00Z") },
  ]));
  assert.equal(result?.isPublic, false);
});

test("getActiveMediaAsset does not return an archived MediaAsset", async () => {
  const result = await getActiveMediaAsset("media-a", mediaAssetReader({
    id: "media-a", storageKey: "media/key.jpg", archivedAt: new Date("2026-12-01T00:00:00Z"),
  }, [{ sitePageId: "about", archivedAt: null }]));
  assert.equal(result, null);
});

test("getActiveMediaAsset keeps an asset public through another page's active link", async () => {
  const result = await getActiveMediaAsset("media-a", mediaAssetReader({
    id: "media-a", storageKey: "media/key.jpg", archivedAt: null,
  }, [{ sitePageId: "another-published-page", archivedAt: null }]));
  assert.equal(result?.isPublic, true);
});

test("saving About archives only the removed SitePageMedia link and has no R2 delete path", async () => {
  const relation = { sitePageId: "page-about", mediaAssetId: "media-a", position: 0, archivedAt: null };
  const recordedCalls = [];
  const currentPage = {
    id: "page-about", slug: "about", title: "Before", lead: "Lead before", mission: "Mission before",
    body: "", directions: [{ title: "A", description: "B" }], updatedByUserId: "user-1", media: [relation],
  };
  const tx = {
    $queryRaw: async () => { recordedCalls.push("advisory-lock"); },
    auditLog: {
      findFirst: async () => null,
      create: async () => { recordedCalls.push("auditLog.create"); },
    },
    sitePage: {
      findUnique: async () => currentPage,
      update: async ({ data }) => { recordedCalls.push("sitePage.update"); return { ...currentPage, ...data }; },
    },
    mediaAsset: {
      count: async () => { recordedCalls.push("mediaAsset.count"); return 0; },
      update: async () => { recordedCalls.push("mediaAsset.update"); },
      delete: async () => { recordedCalls.push("mediaAsset.delete"); },
    },
    sitePageMedia: {
      updateMany: async ({ where, data }) => {
        recordedCalls.push("sitePageMedia.updateMany");
        assert.deepEqual(where, { sitePageId: "page-about", mediaAssetId: { in: ["media-a"] }, archivedAt: null });
        assert.equal(Object.keys(data).join(","), "archivedAt");
        relation.archivedAt = data.archivedAt;
        return { count: 1 };
      },
      update: async () => { recordedCalls.push("sitePageMedia.update"); },
      create: async () => { recordedCalls.push("sitePageMedia.create"); },
    },
  };

  await updateAboutPageWrite(tx, "user-1", "save-about-test-key", {
    title: "After", lead: "Lead after", mission: "Mission after", body: "",
    directions: [{ title: "A", description: "B" }], mediaIds: [],
  });

  assert.ok(relation.archivedAt instanceof Date);
  assert.deepEqual(recordedCalls.filter((call) => call.startsWith("mediaAsset.")), []);
  assert.ok(recordedCalls.includes("sitePageMedia.updateMany"));
  assert.equal(recordedCalls.filter((call) => call === "sitePageMedia.updateMany").length, 1);
  assert.deepEqual(recordedCalls.filter((call) => call.startsWith("sitePageMedia.")), ["sitePageMedia.updateMany"]);

  const savePathSource = await readFile(new URL("../lib/admin/site-page.ts", import.meta.url), "utf8");
  const linkArchiveSource = await readFile(new URL("../lib/admin/site-page-access.ts", import.meta.url), "utf8");
  assert.doesNotMatch(savePathSource, /r2-storage|DeleteObjectCommand|deleteObject/i);
  assert.doesNotMatch(linkArchiveSource, /r2-storage|DeleteObjectCommand|deleteObject/i);
});

test("createMediaAssetWrite strips extra fields like checksumSha256 and writes MEDIA_CREATED audit log", async () => {
  const recorded = { createData: null, auditEntries: [] };
  const tx = {
    $queryRaw: async () => {},
    auditLog: {
      findFirst: async () => null,
      create: async ({ data }) => { recorded.auditEntries.push(data); },
    },
    mediaAsset: {
      create: async ({ data }) => {
        recorded.createData = data;
        return { id: "media-new", ...data };
      },
    },
  };

  const payloadWithExtra = {
    storageKey: "media/user-1/abc.jpg",
    originalFileName: "photo.jpg",
    contentType: "image/jpeg",
    sizeBytes: 1234,
    altText: "Тестове фото",
    checksumSha256: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
  };

  const result = await createMediaAssetWrite(tx, "user-1", "media-create-test-key", payloadWithExtra);
  assert.equal(result.status, 201);
  assert.equal(result.body.mediaId, "media-new");
  assert.deepEqual(Object.keys(recorded.createData).sort(), [
    "altText",
    "contentType",
    "originalFileName",
    "sizeBytes",
    "storageKey",
    "uploadedByUserId",
  ]);
  assert.equal("checksumSha256" in recorded.createData, false);
  const mediaCreated = recorded.auditEntries.find((entry) => entry.action === "MEDIA_CREATED");
  assert.ok(mediaCreated);
  assert.equal(mediaCreated.targetType, "MediaAsset");
  assert.equal(mediaCreated.targetId, "media-new");
});

test("non-public media delivery route restricts access to SUPER_ADMIN", async () => {
  const routeSource = await readFile(new URL("../app/api/media/[id]/route.ts", import.meta.url), "utf8");
  assert.match(routeSource, /if \(!user \|\| user\.role !== "SUPER_ADMIN"\)/);
  assert.doesNotMatch(routeSource, /user\.role !== "ADMIN"/);
});

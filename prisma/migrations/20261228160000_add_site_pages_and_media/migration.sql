-- CreateTable
CREATE TABLE "SitePage" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "lead" TEXT NOT NULL,
    "mission" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "directions" JSONB NOT NULL,
    "updatedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SitePage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "storageKey" VARCHAR(512) NOT NULL,
    "originalFileName" VARCHAR(255) NOT NULL,
    "contentType" VARCHAR(100) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "altText" VARCHAR(300) NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SitePageMedia" (
    "sitePageId" TEXT NOT NULL,
    "mediaAssetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SitePageMedia_pkey" PRIMARY KEY ("sitePageId", "mediaAssetId")
);

-- CreateIndex
CREATE UNIQUE INDEX "SitePage_slug_key" ON "SitePage"("slug");
CREATE INDEX "SitePage_updatedByUserId_updatedAt_idx" ON "SitePage"("updatedByUserId", "updatedAt" DESC);
CREATE UNIQUE INDEX "MediaAsset_storageKey_key" ON "MediaAsset"("storageKey");
CREATE INDEX "MediaAsset_archivedAt_createdAt_idx" ON "MediaAsset"("archivedAt", "createdAt" DESC);
CREATE INDEX "MediaAsset_uploadedByUserId_createdAt_idx" ON "MediaAsset"("uploadedByUserId", "createdAt" DESC);
CREATE INDEX "SitePageMedia_sitePageId_position_idx" ON "SitePageMedia"("sitePageId", "position");
CREATE INDEX "SitePageMedia_sitePageId_archivedAt_position_idx" ON "SitePageMedia"("sitePageId", "archivedAt", "position");
CREATE INDEX "SitePageMedia_mediaAssetId_idx" ON "SitePageMedia"("mediaAssetId");

-- AddForeignKey
ALTER TABLE "SitePage" ADD CONSTRAINT "SitePage_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SitePageMedia" ADD CONSTRAINT "SitePageMedia_sitePageId_fkey" FOREIGN KEY ("sitePageId") REFERENCES "SitePage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SitePageMedia" ADD CONSTRAINT "SitePageMedia_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

import { createHmac } from "node:crypto";

export type MediaUploadInput = {
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  altText: string;
  checksumSha256: string;
};

const imageMaxSize = 15 * 1024 * 1024;
const pdfMaxSize = 25 * 1024 * 1024;

function mediaExtension(contentType: string) {
  const known: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/svg+xml": "svg",
    "application/pdf": "pdf",
  };
  if (known[contentType]) return known[contentType];
  const subtype = contentType.split("/", 2)[1] ?? "";
  const normalized = subtype.split("+", 1)[0].replace(/[^a-z0-9]/gi, "").toLowerCase();
  return normalized || "bin";
}

export function parseMediaUploadInput(value: Record<string, unknown>): MediaUploadInput | null {
  const allowedKeys = new Set(["originalFileName", "contentType", "sizeBytes", "altText", "checksumSha256"]);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) return null;
  const rawName = value.originalFileName;
  const contentType = value.contentType;
  const sizeBytes = value.sizeBytes;
  const rawAltText = value.altText;
  const checksumSha256 = value.checksumSha256;
  if (typeof rawName !== "string" || typeof contentType !== "string" || typeof sizeBytes !== "number" || typeof rawAltText !== "string" || typeof checksumSha256 !== "string") return null;
  const originalFileName = rawName.trim().replace(/[\\/\u0000-\u001f\u007f]/g, "").slice(0, 255);
  const altText = rawAltText.trim();
  const isImage = contentType.startsWith("image/");
  const maxSize = isImage ? imageMaxSize : contentType === "application/pdf" ? pdfMaxSize : null;
  if (!originalFileName || originalFileName === "." || originalFileName === ".." || !maxSize) return null;
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > maxSize) return null;
  if (altText.length > 300 || (contentType.startsWith("image/") && !altText)) return null;
  if (!/^[A-Za-z0-9+/]{43}=$/.test(checksumSha256)) return null;
  return { originalFileName, contentType, sizeBytes, altText, checksumSha256 };
}

export function createMediaStorageKey(actorUserId: string, idempotencyKey: string, input: MediaUploadInput) {
  const secret = process.env["SESSION_SECRET"];
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) throw new Error("SESSION_SECRET must contain at least 32 bytes.");
  const payload = JSON.stringify([actorUserId, idempotencyKey, input.originalFileName, input.contentType, input.sizeBytes, input.altText, input.checksumSha256]);
  const digest = createHmac("sha256", secret).update(payload).digest("hex");
  return `media/${actorUserId}/${digest}.${mediaExtension(input.contentType)}`;
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

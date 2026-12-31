import "server-only";

import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

type R2Config = { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string };
let cached: { signature: string; client: S3Client; bucket: string } | undefined;

function config(): R2Config {
  const endpoint = process.env["R2_S3_ENDPOINT"]?.trim() ?? "";
  const bucket = process.env["R2_BUCKET_NAME"]?.trim() ?? "";
  const accessKeyId = process.env["R2_ACCESS_KEY_ID"]?.trim() ?? "";
  const secretAccessKey = process.env["R2_SECRET_ACCESS_KEY"]?.trim() ?? "";
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("R2 storage is not configured. Set R2_S3_ENDPOINT, R2_BUCKET_NAME, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.");
  }
  const parsedEndpoint = new URL(endpoint);
  if (parsedEndpoint.protocol !== "https:" || parsedEndpoint.username || parsedEndpoint.password || parsedEndpoint.search || parsedEndpoint.hash) {
    throw new Error("R2_S3_ENDPOINT must be a clean HTTPS endpoint URL.");
  }
  return { endpoint: parsedEndpoint.origin, bucket, accessKeyId, secretAccessKey };
}

function client() {
  const current = config();
  const signature = `${current.endpoint}:${current.bucket}:${current.accessKeyId}:${current.secretAccessKey}`;
  if (cached?.signature === signature) return cached;
  cached?.client.destroy();
  const created = new S3Client({
    endpoint: current.endpoint,
    region: "auto",
    forcePathStyle: true,
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: current.accessKeyId, secretAccessKey: current.secretAccessKey },
  });
  cached = { signature, client: created, bucket: current.bucket };
  return cached;
}

export async function createR2UploadUrl(input: { storageKey: string; contentType: string; checksumSha256: string }) {
  const storage = client();
  const command = new PutObjectCommand({
    Bucket: storage.bucket,
    Key: input.storageKey,
    ContentType: input.contentType,
    ChecksumSHA256: input.checksumSha256,
  });
  return getSignedUrl(storage.client, command, {
    expiresIn: 300,
    signableHeaders: new Set(["content-type", "x-amz-checksum-sha256"]),
    unhoistableHeaders: new Set(["content-type", "x-amz-checksum-sha256"]),
  });
}

export async function uploadR2Object(input: { storageKey: string; contentType: string; checksumSha256: string; body: Uint8Array }) {
  const storage = client();
  const command = new PutObjectCommand({
    Bucket: storage.bucket,
    Key: input.storageKey,
    ContentType: input.contentType,
    Body: input.body,
  });
  await storage.client.send(command);
}

export async function deleteR2Object(storageKey: string) {
  const storage = client();
  await storage.client.send(new DeleteObjectCommand({ Bucket: storage.bucket, Key: storageKey }));
}

export async function verifyR2Upload(input: { storageKey: string; contentType: string; sizeBytes: number }) {
  const storage = client();
  const result = await storage.client.send(new HeadObjectCommand({ Bucket: storage.bucket, Key: input.storageKey }));
  if (result.ContentLength !== input.sizeBytes || result.ContentType !== input.contentType) return false;
  const sample = await storage.client.send(new GetObjectCommand({ Bucket: storage.bucket, Key: input.storageKey, Range: "bytes=0-31" }));
  const bytes = sample.Body ? await sample.Body.transformToByteArray() : new Uint8Array();
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.slice(start, start + length));
  if (input.contentType.startsWith("image/")) return true;
  switch (input.contentType) {
    case "image/jpeg": return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png": return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte);
    case "image/webp": return ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP";
    case "image/gif": return ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a";
    case "image/avif": return ascii(4, 4) === "ftyp" && ["avif", "avis"].includes(ascii(8, 4));
    case "application/pdf": return ascii(0, 5) === "%PDF-";
    default: return false;
  }
}

export async function createR2DownloadUrl(storageKey: string) {
  const storage = client();
  return getSignedUrl(storage.client, new GetObjectCommand({ Bucket: storage.bucket, Key: storageKey }), { expiresIn: 300 });
}

export async function getR2Object(storageKey: string) {
  const storage = client();
  return storage.client.send(new GetObjectCommand({ Bucket: storage.bucket, Key: storageKey }));
}

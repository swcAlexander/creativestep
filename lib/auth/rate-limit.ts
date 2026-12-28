import { createHash } from "node:crypto";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const MAX_IDENTITIES = 10_000;
const buckets = new Map<string, { failures: number; expiresAt: number }>();
let operations = 0;

export function signInRateLimitKey(normalizedEmail: string) {
  return createHash("sha256").update(normalizedEmail).digest("hex");
}

export function signInRateLimitStatus(key: string, now = Date.now()) {
  const bucket = buckets.get(key);
  if (!bucket) return { allowed: true, retryAfterSeconds: 0 };
  if (bucket.expiresAt <= now) {
    buckets.delete(key);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  return {
    allowed: bucket.failures < MAX_FAILURES,
    retryAfterSeconds: bucket.failures < MAX_FAILURES ? 0 : Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000)),
  };
}

export function recordSignInFailure(key: string, now = Date.now()) {
  const existing = buckets.get(key);
  const bucket = existing && existing.expiresAt > now
    ? { failures: Math.min(existing.failures + 1, MAX_FAILURES), expiresAt: existing.expiresAt }
    : { failures: 1, expiresAt: now + WINDOW_MS };
  buckets.set(key, bucket);

  operations += 1;
  if (operations % 64 === 0 || buckets.size > MAX_IDENTITIES) {
    for (const [identity, value] of buckets) if (value.expiresAt <= now) buckets.delete(identity);
  }
  while (buckets.size > MAX_IDENTITIES) buckets.delete(buckets.keys().next().value as string);
}

export function clearSignInFailures(key: string) {
  buckets.delete(key);
}

import assert from "node:assert/strict";
import { clearSignInFailures, recordSignInFailure, signInRateLimitKey, signInRateLimitStatus } from "../lib/auth/rate-limit";

const key = signInRateLimitKey(`rate-limit-test-${Date.now()}@example.invalid`);
assert.match(key, /^[a-f0-9]{64}$/);
assert.equal(signInRateLimitStatus(key, 1_000).allowed, true);

for (let attempt = 0; attempt < 5; attempt += 1) recordSignInFailure(key, 1_000 + attempt);
const blocked = signInRateLimitStatus(key, 1_010);
assert.equal(blocked.allowed, false);
assert.ok(blocked.retryAfterSeconds > 0);
assert.equal(signInRateLimitStatus(key, 901_001).allowed, true, "The bucket should expire after fifteen minutes.");

recordSignInFailure(key, 2_000);
clearSignInFailures(key);
assert.equal(signInRateLimitStatus(key, 2_001).allowed, true, "A successful sign-in should clear failures.");
console.log("Authentication rate-limit checks passed.");

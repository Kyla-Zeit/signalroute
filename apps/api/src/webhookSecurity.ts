import { createHash, timingSafeEqual } from "node:crypto";

export function verifyHubSpotWebhook(rawBody: string, signature: string | undefined): boolean {
  const secret = process.env.HUBSPOT_CLIENT_SECRET;
  if (!secret) return true;
  if (!signature) return false;

  const expected = createHash("sha256").update(secret + rawBody).digest("hex");
  const left = Buffer.from(expected);
  const right = Buffer.from(signature);
  return left.length === right.length && timingSafeEqual(left, right);
}

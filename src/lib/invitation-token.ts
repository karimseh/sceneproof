import "server-only";

import { createHash, randomBytes } from "node:crypto";

const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function hashInvitationToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createInvitationToken() {
  const token = randomBytes(32).toString("hex");

  return {
    token,
    tokenHash: hashInvitationToken(token),
    expiresAt: new Date(Date.now() + INVITATION_LIFETIME_MS),
  };
}

import { MessagePolicy } from "@prisma/client";

const SUSPICIOUS_DOMAINS = [
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "rb.gy",
  "ow.ly",
  "is.gd",
  "cutt.ly",
  "grabify.link",
];

const HARASSMENT_TERMS = [
  "kill yourself",
  "kys",
  "doxx",
  "scam-drop",
  "free-crypto-airdrop",
];

export interface SafetyScanResult {
  allowed: boolean;
  flaggedLinks: boolean;
  reason?: string;
}

export function scanChatMessageContent(body: string): SafetyScanResult {
  const lower = body.toLowerCase();

  for (const term of HARASSMENT_TERMS) {
    if (lower.includes(term)) {
      return {
        allowed: false,
        flaggedLinks: false,
        reason: "Message blocked by safety and anti-harassment filter.",
      };
    }
  }

  const urls = body.match(/https?:\/\/[^\s]+/gi) || [];
  let flaggedLinks = false;
  for (const rawUrl of urls) {
    try {
      const parsed = new URL(rawUrl);
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname)) {
        flaggedLinks = true;
      }
      if (SUSPICIOUS_DOMAINS.some((d) => parsed.hostname === d || parsed.hostname.endsWith(`.${d}`))) {
        flaggedLinks = true;
      }
      if (parsed.username || parsed.password) {
        return {
          allowed: false,
          flaggedLinks: true,
          reason: "Credential-embedded URLs are not permitted in chat.",
        };
      }
    } catch {
      flaggedLinks = true;
    }
  }

  return { allowed: true, flaggedLinks };
}

export type DirectMessageDecision = "ALLOWED" | "REQUIRES_REQUEST" | "DENIED";

export function evaluateDirectMessagePermission(params: {
  senderId: string;
  recipientId: string;
  recipientPolicy: MessagePolicy;
  recipientFollowsSender: boolean;
  isBlockedEitherWay: boolean;
  existingRequestStatus?: "PENDING" | "ACCEPTED" | "IGNORED" | "BLOCKED" | null;
}): { decision: DirectMessageDecision; reason?: string } {
  if (params.senderId === params.recipientId) {
    return { decision: "DENIED", reason: "Cannot start a direct conversation with yourself." };
  }
  if (params.isBlockedEitherWay || params.existingRequestStatus === "BLOCKED") {
    return { decision: "DENIED", reason: "Messaging is unavailable between these accounts." };
  }
  if (params.existingRequestStatus === "ACCEPTED" || params.recipientFollowsSender) {
    return { decision: "ALLOWED" };
  }
  if (params.recipientPolicy === "NOBODY") {
    return { decision: "DENIED", reason: "This member has turned off direct messages." };
  }
  if (params.recipientPolicy === "FOLLOWERS_ONLY") {
    return {
      decision: "DENIED",
      reason: "This member only accepts direct messages from people they follow.",
    };
  }
  // Liberal default: anyone can message, routed via MessageRequest inbox until accepted
  return { decision: "REQUIRES_REQUEST" };
}

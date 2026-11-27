import { describe, expect, it } from "vitest";
import { evaluateDirectMessagePermission, scanChatMessageContent } from "@/lib/safety/moderation";

describe("Chat permissions and safety filters", () => {
  it("routes non-follower DMs into Message Requests when recipient allows EVERYONE", () => {
    const res = evaluateDirectMessagePermission({
      senderId: "u1",
      recipientId: "u2",
      recipientPolicy: "EVERYONE",
      recipientFollowsSender: false,
      isBlockedEitherWay: false,
    });
    expect(res.decision).toBe("REQUIRES_REQUEST");
  });

  it("allows direct messaging when recipient follows sender or accepted request", () => {
    expect(
      evaluateDirectMessagePermission({
        senderId: "u1",
        recipientId: "u2",
        recipientPolicy: "FOLLOWERS_ONLY",
        recipientFollowsSender: true,
        isBlockedEitherWay: false,
      }).decision
    ).toBe("ALLOWED");

    expect(
      evaluateDirectMessagePermission({
        senderId: "u1",
        recipientId: "u2",
        recipientPolicy: "EVERYONE",
        recipientFollowsSender: false,
        isBlockedEitherWay: false,
        existingRequestStatus: "ACCEPTED",
      }).decision
    ).toBe("ALLOWED");
  });

  it("blocks DMs when recipient disabled DMs, restricted to followers, or blocked", () => {
    expect(
      evaluateDirectMessagePermission({
        senderId: "u1",
        recipientId: "u2",
        recipientPolicy: "FOLLOWERS_ONLY",
        recipientFollowsSender: false,
        isBlockedEitherWay: false,
      }).decision
    ).toBe("DENIED");

    expect(
      evaluateDirectMessagePermission({
        senderId: "u1",
        recipientId: "u2",
        recipientPolicy: "EVERYONE",
        recipientFollowsSender: true,
        isBlockedEitherWay: true,
      }).decision
    ).toBe("DENIED");
  });

  it("flags shortened URLs and blocks severe harassment", () => {
    const shortUrlScan = scanChatMessageContent("Check this paper https://bit.ly/3xyz");
    expect(shortUrlScan.allowed).toBe(true);
    expect(shortUrlScan.flaggedLinks).toBe(true);

    const blockedScan = scanChatMessageContent("kill yourself");
    expect(blockedScan.allowed).toBe(false);
  });
});

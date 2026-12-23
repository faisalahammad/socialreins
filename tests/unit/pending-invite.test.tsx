// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { forgetInvitation, rememberInvitation, takeInvitation } from "@/lib/pending-invite";

const day = 24 * 60 * 60 * 1000;

describe("an invitation opened while signed out", () => {
  beforeEach(() => localStorage.clear());

  it("is gone back to once", () => {
    rememberInvitation("abc123");
    expect(takeInvitation()).toBe("/invitations/abc123");
    expect(takeInvitation()).toBeNull();
  });

  it("is dropped after the 7 days an invitation is good for", () => {
    rememberInvitation("abc123", 0);
    expect(takeInvitation(8 * day)).toBeNull();
    rememberInvitation("abc123", 0);
    expect(takeInvitation(6 * day)).toBe("/invitations/abc123");
  });

  it("never leads anywhere but to an invitation", () => {
    rememberInvitation("../admin");
    expect(takeInvitation()).toBeNull();
    for (const kept of ["not json", "null", JSON.stringify({ token: "/evil.example", at: Date.now() }), JSON.stringify({ token: "abc" })]) {
      localStorage.setItem("sr-invitation", kept);
      expect(takeInvitation(), kept).toBeNull();
      expect(localStorage.length).toBe(0);
    }
  });

  it("can be forgotten", () => {
    rememberInvitation("abc123");
    forgetInvitation();
    expect(takeInvitation()).toBeNull();
  });
});

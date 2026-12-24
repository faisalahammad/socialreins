import { describe, expect, it } from "vitest";
import { destination } from "@/lib/mcp-oauth";

describe("where an app's access goes", () => {
  it("names the site, this computer or the app's own links", () => {
    expect(destination("https://claude.ai/api/mcp/auth_callback")).toBe("claude.ai");
    expect(destination("https://claude.ai.evil.example:8443/cb")).toBe("claude.ai.evil.example:8443");
    expect(destination("http://127.0.0.1:51000/cb")).toBe("an app on this computer");
    expect(destination("cursor://anysphere.cursor-mcp/oauth/callback")).toBe("the app that opens cursor:// links");
  });
});

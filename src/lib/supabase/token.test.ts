import { jwtVerify } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const SECRET = "test-secret-test-secret-test-secret-12";

describe("mintSupabaseToken", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SUPABASE_JWT_SECRET", SECRET);
  });

  it("signs an authenticated-role HS256 token whose sub is the user", async () => {
    const { mintSupabaseToken } = await import("./token");
    const { token, exp } = await mintSupabaseToken("11111111-1111-4111-8111-111111111111");
    const { payload, protectedHeader } = await jwtVerify(token, new TextEncoder().encode(SECRET), {
      audience: "authenticated",
    });
    expect(protectedHeader.alg).toBe("HS256");
    expect(payload.sub).toBe("11111111-1111-4111-8111-111111111111");
    expect(payload.role).toBe("authenticated");
    expect(payload.exp).toBe(exp);
    expect(exp - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(600);
  });

  it("is rejected with another secret", async () => {
    const { mintSupabaseToken } = await import("./token");
    const { token } = await mintSupabaseToken("u");
    await expect(jwtVerify(token, new TextEncoder().encode("another-secret-another-secret-123456"))).rejects.toThrow();
  });
});

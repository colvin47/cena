import { afterEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import * as database from "./db";
import type { TrpcContext } from "./_core/context";

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

afterEach(() => vi.restoreAllMocks());

describe("scene.artistDetail", () => {
  it("exposes the public read-only procedure and forwards a valid handle", async () => {
    const read = vi.spyOn(database, "getPublicArtistDetail").mockResolvedValue(null);
    const caller = appRouter.createCaller(createPublicContext());

    await expect(caller.scene.artistDetail({ handle: "@Beco_13" })).resolves.toBeNull();
    expect(read).toHaveBeenCalledWith("@Beco_13");
  });

  it("rejects malformed handles before any database read", async () => {
    const read = vi.spyOn(database, "getPublicArtistDetail").mockResolvedValue(null);
    const caller = appRouter.createCaller(createPublicContext());

    await expect(caller.scene.artistDetail({ handle: "invalid/name" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(read).not.toHaveBeenCalled();
  });
});

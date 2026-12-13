import { describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
vi.mock("./db", async importOriginal => {
  const actual = await importOriginal<typeof import("./db")>();
  return { ...actual, createModerationReport: vi.fn() };
});
import { createModerationReport } from "./db";
import { appRouter } from "./routers";
const report = vi.mocked(createModerationReport);
const caller = () => appRouter.createCaller({ user: { id: 71, accountType: "listener", role: "user" } as any, req: {} as any, res: {} as any });
describe("reportContent isolated router contract", () => {
  it.each(["track", "artist", "event", "collective"] as const)("accepts existing %s reports", async targetType => {
    report.mockResolvedValueOnce({ id: 10, missing: false });
    await expect(caller().scene.reportContent({ targetType, targetId: 8, reason: "Abuso" })).resolves.toEqual({ reported: true, id: 10 });
    expect(report).toHaveBeenCalledWith({ reporterId: 71, targetType, targetId: 8, reason: "Abuso" });
  });
  it("returns NOT_FOUND for absent or unavailable targets", async () => {
    report.mockResolvedValueOnce({ missing: true });
    await expect(caller().scene.reportContent({ targetType: "event", targetId: 999, reason: "Abuso" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("propagates database failures as server errors rather than claiming success", async () => {
    report.mockRejectedValueOnce(new Error("Database unavailable"));
    await expect(caller().scene.reportContent({ targetType: "artist", targetId: 4, reason: "Abuso" })).rejects.toThrow("Database unavailable");
  });
});

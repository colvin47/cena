import { describe, expect, it } from "vitest";
import { moderationDecisionNotice } from "./_core/moderation-notice";

describe("moderationDecisionNotice", () => {
  it("does not notify before a final moderation decision", () => {
    expect(moderationDecisionNotice("open")).toBeNull();
    expect(moderationDecisionNotice("reviewed")).toBeNull();
  });

  it("returns privacy-preserving messages for both final outcomes", () => {
    expect(moderationDecisionNotice("resolved")?.title).toBe("Denúncia analisada");
    expect(moderationDecisionNotice("resolved")?.body).toContain("Por privacidade");
    expect(moderationDecisionNotice("rejected")?.body).toContain("não aplicar uma medida");
  });
});

export type ModerationReportStatus = "open" | "reviewed" | "resolved" | "rejected";

export function moderationDecisionNotice(status: ModerationReportStatus): { title: string; body: string } | null {
  if (status === "resolved") {
    return {
      title: "Denúncia analisada",
      body: "A equipe concluiu a análise da sua denúncia. Por privacidade, não compartilhamos os detalhes das medidas adotadas. Obrigado por ajudar a manter o CENA seguro.",
    };
  }
  if (status === "rejected") {
    return {
      title: "Denúncia analisada",
      body: "A equipe analisou sua denúncia e decidiu não aplicar uma medida sobre o conteúdo neste momento. Obrigado por ajudar a manter o CENA seguro.",
    };
  }
  return null;
}

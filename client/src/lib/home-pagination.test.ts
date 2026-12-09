import { describe, expect, it } from "vitest";
import { mergeById } from "./home-pagination";

describe("mergeById", () => {
  it("concatena páginas preservando ordem e remove itens repetidos", () => {
    const result = mergeById(
      [{ id: 1, label: "primeiro" }, { id: 2, label: "segundo" }],
      [{ id: 2, label: "segundo atualizado" }, { id: 3, label: "terceiro" }],
    );
    expect(result).toEqual([
      { id: 1, label: "primeiro" },
      { id: 2, label: "segundo atualizado" },
      { id: 3, label: "terceiro" },
    ]);
  });

  it("não altera os arrays de entrada", () => {
    const current = [{ id: 1 }];
    const incoming = [{ id: 2 }];
    mergeById(current, incoming);
    expect(current).toEqual([{ id: 1 }]);
    expect(incoming).toEqual([{ id: 2 }]);
  });
});

import { describe, expect, it } from "vitest";

import { toFriendlyErrorMessage } from "./errors";

describe("toFriendlyErrorMessage", () => {
  it("mantém somente a primeira linha útil de um erro técnico", () => {
    const error = { message: "Falha legível\n    at requestSimulation (api.js:42:5)" };

    expect(toFriendlyErrorMessage(error, "http://localhost:8000")).toBe("Falha legível");
  });

  it("não expõe documentos HTML retornados por uma falha intermediária", () => {
    expect(
      toFriendlyErrorMessage(
        { message: "<!doctype html><html><body>proxy stack trace</body></html>" },
        "http://localhost:8000",
        "Falha segura.",
      ),
    ).toBe("Falha segura.");
  });

  it("limita mensagens inesperadas extensas sem perder o resumo", () => {
    const message = `Falha: ${"x".repeat(400)}`;
    const result = toFriendlyErrorMessage({ message }, "http://localhost:8000");

    expect(result.length).toBeLessThanOrEqual(320);
    expect(result.startsWith("Falha: ")).toBe(true);
    expect(result.endsWith("…")).toBe(true);
  });

  it("preserva os mapeamentos amigáveis existentes", () => {
    expect(
      toFriendlyErrorMessage(new Error("r0 deve ser > 2M"), "http://localhost:8000"),
    ).toBe("Raio inicial invalido. Use r0 > 2M para iniciar fora do horizonte.");
  });
});

/* @vitest-environment jsdom */

import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AdvancedParameters } from "./AdvancedParameters";

function Harness() {
  const [expanded, setExpanded] = useState(false);
  return (
    <AdvancedParameters
      id="test-advanced-parameters"
      expanded={expanded}
      onToggle={() => setExpanded((current) => !current)}
    >
      <label>
        Campo avançado
        <input type="number" />
      </label>
    </AdvancedParameters>
  );
}

afterEach(() => cleanup());

describe("opções avançadas", () => {
  it("começa fechada e relaciona o botão semântico à região controlada", () => {
    const { container } = render(<Harness />);
    const toggle = screen.getByRole("button", { name: "Mostrar opções avançadas" });
    const content = container.querySelector("#test-advanced-parameters");

    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.getAttribute("type")).toBe("button");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("test-advanced-parameters");
    expect(content.hidden).toBe(true);
    expect(content.getAttribute("role")).toBe("region");
    expect(content.getAttribute("aria-labelledby")).toBe(toggle.id);
  });

  it("abre e fecha por ativação do botão, preservando o conteúdo montado", () => {
    const { container } = render(<Harness />);
    const content = container.querySelector("#test-advanced-parameters");
    const input = screen.getByLabelText("Campo avançado");

    fireEvent.click(screen.getByRole("button", { name: "Mostrar opções avançadas" }));
    expect(content.hidden).toBe(false);
    expect(screen.getByRole("button", { name: "Ocultar opções avançadas" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByLabelText("Campo avançado")).toBe(input);

    fireEvent.click(screen.getByRole("button", { name: "Ocultar opções avançadas" }));
    expect(content.hidden).toBe(true);
    expect(screen.getByRole("button", { name: "Mostrar opções avançadas" }).getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByLabelText("Campo avançado")).toBe(input);
  });
});

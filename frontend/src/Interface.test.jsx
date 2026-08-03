/* @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react-plotly.js", () => ({
  default: ({ layout }) => <div data-testid="plotly-plot" aria-label={layout?.title ?? "Gráfico"} />,
}));

vi.mock("plotly.js/dist/plotly", () => ({
  default: { Plots: { resize: vi.fn() } },
}));

vi.mock("./hooks/useSchwarzschildSimulation", () => ({
  useSchwarzschildSimulation: () => ({
    draftParams: {
      particle: "massive",
      M: 1,
      E: 1.05,
      L: 4.2,
      r0: 20,
      radial_sign: "in",
      turns: 6,
      n: 4000,
      r_min: 2.2,
      r_max: 50,
      n_veff: 2000,
    },
    setNum: () => vi.fn(),
    setStr: () => vi.fn(),
    useEnergyParam: true,
    setUseEnergyParam: vi.fn(),
    draftUseEnergyParamForMassive: true,
    autoRange: true,
    setAutoRange: vi.fn(),
    draftRMinUsed: 2.2,
    draftRMaxUsed: 50,
    appliedSimulation: {
      params: {
        particle: "massive",
        M: 1,
        E: 1.05,
        L: 4.2,
        r0: 20,
        radial_sign: "in",
        turns: 6,
        n: 4000,
        r_min: 2.2,
        r_max: 50,
        n_veff: 2000,
      },
      useEnergyParam: true,
      autoRange: true,
      phiMax: 12 * Math.PI,
      b: 4,
      bcrit: 3 * Math.sqrt(3),
      energyParam: 1.05,
      energyLabel: "Ebar",
      horizon: 2,
      photonSphere: 3,
      critPoints: [],
      potentialStats: { vmax: 0.02 },
      orbit: {
        x: [20, 18],
        y: [0, 2],
        meta: { points_returned: 2, captured: false },
      },
      potential: { r: [2.2, 10], U_eff: [-0.1, 0.02], meta: { n: 2 } },
      generationId: 1,
    },
    hasPendingChanges: false,
    orbitLoading: false,
    potentialLoading: false,
    runSimulation: vi.fn(),
    resetDefaults: vi.fn(),
    orbitErr: "",
    potentialErr: "",
  }),
}));

vi.mock("./hooks/useLegacyNcSimulation", () => ({
  useLegacyNcSimulation: () => ({
    legacyParams: {
      particle: "massive",
      theta: 0.05,
      L: 1,
      E: 0.1,
      b: 5,
      auto_rst: true,
      rst: 12,
      norbit: 50,
      capture_radius: 2,
      n: 5000,
      r_min: 0.05,
      n_veff: 50000,
    },
    legacyTraj: {
      x: [12, 11],
      y: [0, 1],
      meta: {
        theta: 0.05,
        M: 1,
        capture_radius: 2,
        points_returned: 2,
        captured: false,
        returned: false,
      },
    },
    legacyVeff: {
      r: [0.05, 12],
      V_eff: [-0.2, 0.1],
      meta: {
        theta: 0.05,
        energy_level: 0.1,
        particle: "massive",
        critical_points: { maxima: [], minima: [] },
      },
    },
    setLegacyNum: () => vi.fn(),
    setLegacyStr: () => vi.fn(),
    setLegacyBool: () => vi.fn(),
    applyLegacyPreset: vi.fn(),
    runLegacySimulation: vi.fn(),
    resetLegacyDefaults: vi.fn(),
    legacyOrbitLoading: false,
    legacyPotentialLoading: false,
    legacyOrbitErr: "",
    legacyPotentialErr: "",
    legacyHasPendingChanges: false,
  }),
}));

import App from "./App";

afterEach(() => {
  cleanup();
});

describe("interface do simulador", () => {
  it("renderiza o novo título, a nova aba e os dois gráficos em cada modo", () => {
    const { container } = render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: "Órbitas Relativísticas NC" })).toBeTruthy();
    const nonCommutativeMode = screen.getByRole("button", { name: "Modelo não comutativo" });
    expect(nonCommutativeMode.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getAllByTestId("plotly-plot")).toHaveLength(2);
    expect(container.querySelector(".plots-grid")?.children).toHaveLength(2);
    const classicLayout = container.querySelector("#classic-panel .simulation-layout");
    expect(classicLayout?.children[0].classList.contains("parameter-row")).toBe(true);
    expect(classicLayout?.children[1].classList.contains("plots-grid")).toBe(true);
    expect(container.querySelector(".parameter-column")).toBeNull();
    expect(container.querySelector(".plot-column")).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "Potencial efetivo clássico" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Órbita clássica" })).toBeTruthy();

    fireEvent.click(nonCommutativeMode);

    expect(nonCommutativeMode.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByTestId("plotly-plot")).toHaveLength(2);
    expect(container.querySelector(".plots-grid")?.children).toHaveLength(2);
    const legacyLayout = container.querySelector("#legacy-panel .simulation-layout");
    expect(legacyLayout?.children[0].classList.contains("parameter-row")).toBe(true);
    expect(legacyLayout?.children[1].classList.contains("plots-grid")).toBe(true);
    expect(screen.getByRole("heading", { level: 3, name: "Potencial efetivo não comutativo" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "Órbita não comutativa" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Mostrar poço completo" })).toBeTruthy();
  });

  it("recolhe e expande os parâmetros com estado independente por aba", () => {
    const { container } = render(<App />);

    const classicContent = container.querySelector("#classic-parameters-content");
    const classicHide = screen.getByRole("button", { name: "Ocultar parâmetros" });
    expect(classicHide.getAttribute("aria-expanded")).toBe("true");
    expect(classicContent?.hidden).toBe(false);

    fireEvent.click(classicHide);

    expect(screen.getByRole("heading", { level: 3, name: "Parâmetros" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mostrar parâmetros" }).getAttribute("aria-expanded")).toBe("false");
    expect(classicContent?.hidden).toBe(true);
    expect(screen.getAllByTestId("plotly-plot")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Modelo não comutativo" }));
    const legacyContent = container.querySelector("#legacy-parameters-content");
    const legacyHide = screen.getByRole("button", { name: "Ocultar parâmetros" });
    expect(legacyHide.getAttribute("aria-expanded")).toBe("true");
    expect(legacyContent?.hidden).toBe(false);

    fireEvent.click(legacyHide);
    expect(legacyContent?.hidden).toBe(true);
    expect(screen.getAllByTestId("plotly-plot")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Schwarzschild clássico" }));
    const classicShow = screen.getByRole("button", { name: "Mostrar parâmetros" });
    expect(classicShow.getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector("#classic-parameters-content")?.hidden).toBe(true);

    fireEvent.click(classicShow);
    expect(screen.getByRole("button", { name: "Ocultar parâmetros" }).getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector("#classic-parameters-content")?.hidden).toBe(false);
  });

  it("mantém as opções avançadas inicialmente fechadas e com estado independente por modo", () => {
    const { container } = render(<App />);

    const classicAdvanced = container.querySelector("#classic-advanced-parameters");
    const classicToggle = screen.getByRole("button", { name: "Mostrar opções avançadas" });
    expect(classicAdvanced?.hidden).toBe(true);
    expect(classicToggle.getAttribute("aria-expanded")).toBe("false");
    expect(classicToggle.getAttribute("aria-controls")).toBe("classic-advanced-parameters");

    fireEvent.click(classicToggle);
    expect(classicAdvanced?.hidden).toBe(false);
    expect(screen.getByRole("button", { name: "Ocultar opções avançadas" }).getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Modelo não comutativo" }));
    const legacyAdvanced = container.querySelector("#legacy-advanced-parameters");
    const legacyToggle = screen.getByRole("button", { name: "Mostrar opções avançadas" });
    expect(legacyAdvanced?.hidden).toBe(true);
    expect(legacyToggle.getAttribute("aria-expanded")).toBe("false");
    expect(legacyToggle.getAttribute("aria-controls")).toBe("legacy-advanced-parameters");

    fireEvent.click(legacyToggle);
    expect(legacyAdvanced?.hidden).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Schwarzschild clássico" }));
    expect(container.querySelector("#classic-advanced-parameters")?.hidden).toBe(false);
    expect(screen.getByRole("button", { name: "Ocultar opções avançadas" }).getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Modelo não comutativo" }));
    expect(container.querySelector("#legacy-advanced-parameters")?.hidden).toBe(false);
    expect(screen.getByRole("button", { name: "Ocultar opções avançadas" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("mantém a explicação fechada inicialmente e permite expandir e recolher", () => {
    const { container } = render(<App />);
    const toggle = screen.getByRole("button", { name: /Entenda o simulador/ });
    const content = container.querySelector("#simulator-explanation-content");

    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(content?.hidden).toBe(true);

    fireEvent.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(content?.hidden).toBe(false);
    expect(within(content).getByText(/Este simulador calcula trajetórias orbitais/)).toBeTruthy();

    const explanationText = content?.textContent ?? "";
    for (const topic of [
      "modo clássico",
      "modo não comutativo",
      "potencial efetivo",
      "trajetória orbital",
      "Massa central",
      "Energia",
      "Momento angular",
      "Raio inicial",
      "Número de pontos",
      "horizonte de eventos",
      "esfera de fótons",
      "regiões permitidas, pontos de retorno",
      "Gerar simulação",
      "captura, espalhamento",
    ]) {
      expect(explanationText).toContain(topic);
    }

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(content?.hidden).toBe(true);
  });
});

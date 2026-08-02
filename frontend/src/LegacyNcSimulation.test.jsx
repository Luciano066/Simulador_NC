/* @vitest-environment jsdom */

import { StrictMode, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiMocks = vi.hoisted(() => ({
  orbit: vi.fn(),
  potential: vi.fn(),
}));

vi.mock("./api/simulate_nc_legacy", () => ({
  simulateOrbitNCLegacy: apiMocks.orbit,
}));

vi.mock("./api/veff_nc_legacy", () => ({
  fetchVeffNCLegacy: apiMocks.potential,
}));

vi.mock("./components/ResponsivePlot", () => ({
  ResponsivePlot: ({ data, layout }) => {
    const isOrbit = layout?.title === "Trajetória orbital não comutativa";
    const primaryTrace = data?.[isOrbit ? 1 : 0] ?? {};
    const traceSummary = (data ?? []).map(({ name, showlegend, type }) => ({ name, showlegend, type }));
    return (
      <div
        data-testid={isOrbit ? "legacy-orbit-plot" : "legacy-potential-plot"}
        data-primary-x={JSON.stringify(primaryTrace.x ?? [])}
        data-primary-y={JSON.stringify(primaryTrace.y ?? [])}
        data-layout={JSON.stringify(layout)}
        data-traces={JSON.stringify(traceSummary)}
      />
    );
  },
}));

import { LegacyNcOrbitPlot } from "./components/LegacyNcOrbitPlot";
import { LegacyNcParameterPanel } from "./components/LegacyNcParameterPanel";
import { LegacyNcPotentialPlot } from "./components/LegacyNcPotentialPlot";
import { useLegacyNcSimulation } from "./hooks/useLegacyNcSimulation";

const plotTheme = {
  paper: "#0f172a",
  plot: "#0b1120",
  grid: "#1e293b",
  text: "#e5e7eb",
  accent: "#38bdf8",
  horizonFill: "rgba(56,189,248,0.12)",
};

const baseLayout = { margin: { l: 48, r: 14, t: 46, b: 42 }, height: 440 };
const axisBase = { automargin: true };

function orbitResult({
  theta = 0.05,
  L = 1,
  E = 0.1,
  particle = "massive",
  b = 5,
  radius = 12,
} = {}) {
  return {
    phi: [0, 0.1],
    r: [radius, radius - 1],
    V_eff: [-0.2, 0.1],
    x: [radius, radius - 1],
    y: [0, 1],
    meta: {
      metric: "nc-legacy",
      particle,
      theta,
      L,
      E,
      b,
      M: 1,
      rst: radius,
      energy_level: particle === "photon" ? 1 / b ** 2 : E,
      capture_radius: 2,
      points_returned: 2,
      captured: false,
      returned: true,
      r_min_orbit: radius - 1,
      r_max_orbit: radius,
    },
  };
}

function potentialResult({
  theta = 0.05,
  L = 1,
  E = 0.1,
  particle = "massive",
  b = 5,
  radius = 12,
} = {}) {
  return {
    r: [0.05, radius],
    V_eff: [-0.2, 0.1],
    meta: {
      metric: "nc-legacy",
      particle,
      theta,
      L,
      E,
      b,
      rst: radius,
      energy_level: particle === "photon" ? 1 / b ** 2 : E,
      critical_points: { maxima: [], minima: [] },
      r_min: 0.05,
      r_max: radius,
      V_min: -0.2,
      V_max: 0.1,
    },
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function LegacyHarness() {
  const legacy = useLegacyNcSimulation();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      <LegacyNcParameterPanel
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((current) => !current)}
        legacyParams={legacy.legacyParams}
        legacyTraj={legacy.legacyTraj}
        legacyVeff={legacy.legacyVeff}
        setLegacyNum={legacy.setLegacyNum}
        setLegacyStr={legacy.setLegacyStr}
        setLegacyBool={legacy.setLegacyBool}
        applyLegacyPreset={legacy.applyLegacyPreset}
        runLegacySimulation={legacy.runLegacySimulation}
        resetLegacyDefaults={legacy.resetLegacyDefaults}
        legacyOrbitLoading={legacy.legacyOrbitLoading}
        legacyPotentialLoading={legacy.legacyPotentialLoading}
        legacyOrbitErr={legacy.legacyOrbitErr}
        legacyPotentialErr={legacy.legacyPotentialErr}
        hasPendingChanges={legacy.legacyHasPendingChanges}
      />
      <LegacyNcPotentialPlot
        legacyVeff={legacy.legacyVeff}
        plotTheme={plotTheme}
        baseLayout={baseLayout}
        axisBase={axisBase}
      />
      <LegacyNcOrbitPlot
        legacyTraj={legacy.legacyTraj}
        plotTheme={plotTheme}
        baseLayout={baseLayout}
        axisBase={axisBase}
      />
    </>
  );
}

function setNumberField(name, value) {
  fireEvent.change(screen.getByRole("spinbutton", { name }), { target: { value: String(value) } });
}

async function waitForInitialSimulation() {
  await waitFor(() => {
    expect(apiMocks.orbit).toHaveBeenCalledTimes(1);
    expect(apiMocks.potential).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("legacy-orbit-plot")).toBeTruthy();
    expect(screen.getByTestId("legacy-potential-plot")).toBeTruthy();
  });
}

function readLegacyPlot(testId) {
  const plot = screen.getByTestId(testId);
  return {
    layout: JSON.parse(plot.getAttribute("data-layout")),
    traces: JSON.parse(plot.getAttribute("data-traces")),
  };
}

beforeEach(() => {
  apiMocks.orbit.mockReset().mockResolvedValue(orbitResult());
  apiMocks.potential.mockReset().mockResolvedValue(potentialResult());
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("simulação do modelo não comutativo", () => {
  it("executa uma única simulação inicial no StrictMode e entrega os dois resultados", async () => {
    render(
      <StrictMode>
        <LegacyHarness />
      </StrictMode>,
    );

    await waitForInitialSimulation();

    expect(apiMocks.orbit).toHaveBeenCalledWith({
      metric: "nc-legacy",
      particle: "massive",
      theta: 0.05,
      L: 1,
      E: 0.1,
      b: 5,
      norbit: 50,
      capture_radius: 2,
      n: 5000,
    });
    expect(apiMocks.potential).toHaveBeenCalledWith({
      metric: "nc-legacy",
      particle: "massive",
      theta: 0.05,
      L: 1,
      E: 0.1,
      b: 5,
      r_min: 0.05,
      r_max: 12,
      n: 50000,
    });
  });

  it("usa legendas NC internas, compactas e com nomes curtos", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();

    const potential = readLegacyPlot("legacy-potential-plot");
    const orbit = readLegacyPlot("legacy-orbit-plot");

    expect(potential.layout.legend).toMatchObject({
      orientation: "v",
      x: 0.98,
      y: 0.98,
      xanchor: "right",
      yanchor: "top",
      bgcolor: "rgba(15, 23, 42, 0.86)",
      borderwidth: 1,
      font: { size: 11, color: "#e5e7eb" },
      itemsizing: "constant",
      itemwidth: 30,
    });
    expect(orbit.layout.legend).toMatchObject({
      orientation: "v",
      x: 0.02,
      y: 0.98,
      xanchor: "left",
      yanchor: "top",
      bgcolor: "rgba(15, 23, 42, 0.86)",
      font: { size: 11, color: "#e5e7eb" },
    });

    for (const plot of [potential, orbit]) {
      expect(plot.layout.legend.x).toBeGreaterThanOrEqual(0);
      expect(plot.layout.legend.x).toBeLessThanOrEqual(1);
      expect(plot.layout.legend.y).toBeGreaterThanOrEqual(0);
      expect(plot.layout.legend.y).toBeLessThanOrEqual(1);
      expect(plot.layout.margin).toEqual(baseLayout.margin);
      expect(plot.layout.xaxis.automargin).toBe(true);
      expect(plot.layout.yaxis.automargin).toBe(true);
    }

    expect(potential.traces.map((trace) => trace.name)).toEqual(["V_eff NC", "E", "maximos", "minimos"]);
    expect(potential.layout.annotations[0].text).toBe("Concentração máxima");
    expect(orbit.traces.map((trace) => trace.name)).toEqual([
      "rho_theta",
      "Trajetória NC",
      "Concentração máxima",
      "Centro",
    ]);
    expect(orbit.traces[0]).toMatchObject({ type: "heatmap", showlegend: false });
    expect(orbit.layout.annotations).toBeUndefined();
  });

  it("usa um clique e o mesmo snapshot para órbita e potencial, com loading coordenado", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();

    setNumberField(/^Parametro theta/, 0.08);
    setNumberField(/^Momento angular \(L\)/, 1.5);
    setNumberField(/^Energia \(E\)/, 0.2);

    expect(apiMocks.orbit).toHaveBeenCalledTimes(1);
    expect(apiMocks.potential).toHaveBeenCalledTimes(1);

    const nextOrbit = deferred();
    const nextPotential = deferred();
    apiMocks.orbit.mockImplementationOnce(() => nextOrbit.promise);
    apiMocks.potential.mockImplementationOnce(() => nextPotential.promise);

    const generateButton = screen.getByRole("button", { name: "Gerar simulacao" });
    const oldOrbitX = screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x");
    const oldPotentialX = screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x");
    fireEvent.click(generateButton);

    const parameterCard = screen.getByRole("heading", { level: 3, name: "Parâmetros" }).closest("article");
    expect(parameterCard?.getAttribute("aria-busy")).toBe("true");
    expect(generateButton.disabled).toBe(true);
    expect(apiMocks.orbit).toHaveBeenCalledTimes(2);
    expect(apiMocks.orbit).toHaveBeenLastCalledWith({
      metric: "nc-legacy",
      particle: "massive",
      theta: 0.08,
      L: 1.5,
      E: 0.2,
      b: 5,
      norbit: 50,
      capture_radius: 2,
      n: 5000,
    });
    expect(apiMocks.potential).toHaveBeenCalledTimes(1);
    setNumberField(/^Parametro theta/, 0.09);

    await act(async () => {
      nextOrbit.resolve(orbitResult({ theta: 0.08, L: 1.5, E: 0.2, radius: 18 }));
      await nextOrbit.promise;
    });

    await waitFor(() => expect(apiMocks.potential).toHaveBeenCalledTimes(2));
    expect(parameterCard?.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x")).toBe(oldOrbitX);
    expect(screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x")).toBe(oldPotentialX);
    expect(apiMocks.potential).toHaveBeenLastCalledWith({
      metric: "nc-legacy",
      particle: "massive",
      theta: 0.08,
      L: 1.5,
      E: 0.2,
      b: 5,
      r_min: 0.05,
      r_max: 18,
      n: 50000,
    });

    await act(async () => {
      nextPotential.resolve(potentialResult({ theta: 0.08, L: 1.5, E: 0.2, radius: 18 }));
      await nextPotential.promise;
    });

    await waitFor(() => {
      expect(parameterCard?.getAttribute("aria-busy")).toBe("false");
      expect(screen.getByRole("button", { name: "Gerar simulacao" }).disabled).toBe(false);
      expect(screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x")).toBe("[18,17]");
      expect(screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x")).toBe("[0.05,18]");
    });
  });

  it.each([
    [
      "arrays vazios",
      { phi: [], r: [], V_eff: [], x: [], y: [], meta: {} },
      { r: [], V_eff: [], meta: {} },
    ],
    [
      "um sentinela isolado em (0,0)",
      { phi: [0], r: [0], V_eff: [0], x: [0], y: [0], meta: {} },
      { r: [0], V_eff: [0], meta: {} },
    ],
    [
      "dados mistos com um sentinela em (0,0)",
      { phi: [0, 0.1], r: [1, 0], V_eff: [0.1, 0], x: [1, 0], y: [0, 0], meta: {} },
      { r: [1, 0], V_eff: [0.1, 0], meta: {} },
    ],
  ])("trata %s como ausência de dados sem desenhar um ponto físico", async (_case, orbitResponse, potentialResponse) => {
    apiMocks.orbit.mockResolvedValueOnce(orbitResponse);
    apiMocks.potential.mockResolvedValueOnce(potentialResponse);

    render(<LegacyHarness />);

    expect(await screen.findByText("Nenhuma trajetória calculada ainda. Clique em Gerar simulação.")).toBeTruthy();
    expect(screen.getByText("Nenhum dado de potencial recebido ainda. Clique em Gerar simulação.")).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));
    expect(screen.queryByTestId("legacy-orbit-plot")).toBeNull();
    expect(screen.queryByTestId("legacy-potential-plot")).toBeNull();
  });

  it("gera o preset de fóton pelo botão principal e alterna a escala do poço", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();

    apiMocks.orbit.mockResolvedValueOnce(orbitResult({ particle: "photon", radius: 50 }));
    apiMocks.potential.mockResolvedValueOnce(potentialResult({ particle: "photon", radius: 50 }));
    fireEvent.click(screen.getByRole("button", { name: "Foton" }));
    fireEvent.click(screen.getByRole("button", { name: "Gerar simulacao" }));

    await waitFor(() => {
      expect(apiMocks.potential).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x")).toBe("[0.05,50]");
    });
    expect(apiMocks.orbit).toHaveBeenLastCalledWith({
      metric: "nc-legacy",
      particle: "photon",
      theta: 0.05,
      L: 1,
      E: 0.1,
      b: 5,
      norbit: 50,
      capture_radius: 2,
      n: 2000,
    });
    expect(apiMocks.potential).toHaveBeenLastCalledWith({
      metric: "nc-legacy",
      particle: "photon",
      theta: 0.05,
      L: 1,
      E: 0.1,
      b: 5,
      r_min: 0.05,
      r_max: 50,
      n: 50000,
    });

    const fullWell = screen.getByRole("checkbox", { name: "Mostrar poço completo" });
    fireEvent.click(fullWell);
    expect(fullWell.checked).toBe(true);
    expect(screen.getByText("Escala completa: minimo e maximo reais da curva.")).toBeTruthy();
  });

  it("mostra falha da órbita, ainda solicita o potencial e preserva o último par válido", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();

    const oldOrbit = screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x");
    const oldPotential = screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x");
    apiMocks.orbit.mockRejectedValueOnce(new Error("serviço orbital indisponível"));
    apiMocks.potential.mockResolvedValueOnce(potentialResult({ theta: 0.06, radius: 16 }));
    setNumberField(/^Parametro theta/, 0.06);

    fireEvent.click(screen.getByRole("button", { name: "Gerar simulacao" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Órbita não comutativa: serviço orbital indisponível");
    expect(apiMocks.potential).toHaveBeenCalledTimes(2);
    expect(apiMocks.potential.mock.calls[1][0]).not.toHaveProperty("r_max");
    expect(screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x")).toBe(oldOrbit);
    expect(screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x")).toBe(oldPotential);
    expect(screen.getByRole("heading", { level: 3, name: "Parâmetros" }).closest("article")?.textContent).toContain(
      "rst = 12.000",
    );
    expect(screen.getByRole("button", { name: "Gerar simulacao" }).disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Ocultar parâmetros" }));
    expect(screen.getByRole("alert").textContent).toContain("serviço orbital indisponível");
  });

  it("mostra falha do potencial e não publica isoladamente a nova órbita", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();

    const oldOrbit = screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x");
    const oldPotential = screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x");
    apiMocks.orbit.mockResolvedValueOnce(orbitResult({ theta: 0.07, radius: 17 }));
    apiMocks.potential.mockRejectedValueOnce(new Error("serviço de potencial indisponível"));
    setNumberField(/^Parametro theta/, 0.07);

    fireEvent.click(screen.getByRole("button", { name: "Gerar simulacao" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Potencial não comutativo: serviço de potencial indisponível");
    expect(screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x")).toBe(oldOrbit);
    expect(screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x")).toBe(oldPotential);
    expect(screen.getByRole("heading", { level: 3, name: "Parâmetros" }).closest("article")?.textContent).toContain(
      "rst = 12.000",
    );
    expect(screen.getByRole("button", { name: "Gerar simulacao" }).disabled).toBe(false);
  });
});

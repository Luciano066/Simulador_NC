/* @vitest-environment jsdom */

import { StrictMode, useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
    const primaryTrace = isOrbit ? data?.find((trace) => trace.name === "Trajetória NC") ?? {} : data?.[0] ?? {};
    const traceSummary = (data ?? []).map(({ name, showlegend, type, mode, x, y, line }) => ({
      name,
      showlegend,
      type,
      mode,
      x,
      y,
      line,
    }));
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
  terminationReason = null,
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
      ...(terminationReason ? { termination_reason: terminationReason } : {}),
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
  const [advancedExpanded, setAdvancedExpanded] = useState(false);

  return (
    <>
      <LegacyNcParameterPanel
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((current) => !current)}
        advancedExpanded={advancedExpanded}
        onToggleAdvanced={() => setAdvancedExpanded((current) => !current)}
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

function openLegacyAdvanced() {
  const toggle = screen.getByRole("button", { name: "Mostrar opções avançadas" });
  fireEvent.click(toggle);
  expect(screen.getByRole("button", { name: "Ocultar opções avançadas" }).getAttribute("aria-expanded")).toBe("true");
  return document.querySelector("#legacy-advanced-parameters");
}

function closeLegacyAdvanced() {
  fireEvent.click(screen.getByRole("button", { name: "Ocultar opções avançadas" }));
  expect(screen.getByRole("button", { name: "Mostrar opções avançadas" }).getAttribute("aria-expanded")).toBe("false");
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
      n: 5000,
    });
  });

  it("só faz a simulação inicial quando autoRun fica verdadeiro, e uma única vez", async () => {
    function AutoRunProbe({ autoRun }) {
      useLegacyNcSimulation({ autoRun });
      return null;
    }

    const { rerender } = render(<AutoRunProbe autoRun={false} />);
    await act(async () => {});
    expect(apiMocks.orbit).not.toHaveBeenCalled();
    expect(apiMocks.potential).not.toHaveBeenCalled();

    rerender(<AutoRunProbe autoRun />);
    await waitFor(() => {
      expect(apiMocks.orbit).toHaveBeenCalledTimes(1);
      expect(apiMocks.potential).toHaveBeenCalledTimes(1);
    });

    rerender(<AutoRunProbe autoRun={false} />);
    rerender(<AutoRunProbe autoRun />);
    await act(async () => {});
    expect(apiMocks.orbit).toHaveBeenCalledTimes(1);
    expect(apiMocks.potential).toHaveBeenCalledTimes(1);
  });

  it("mostra que está calculando nos gráficos NC enquanto ainda não há dados", () => {
    render(
      <>
        <LegacyNcPotentialPlot legacyVeff={null} loading plotTheme={plotTheme} baseLayout={baseLayout} axisBase={axisBase} />
        <LegacyNcOrbitPlot legacyTraj={null} loading plotTheme={plotTheme} baseLayout={baseLayout} axisBase={axisBase} />
      </>,
    );

    expect(screen.getByText("Calculando potencial…")).toBeTruthy();
    expect(screen.getByText("Calculando trajetória…")).toBeTruthy();
  });

  it("enquadra o poço e a linha de energia sem deixar a parede perto de r = 0 achatar a escala", () => {
    const r = Array.from({ length: 2000 }, (_, index) => 0.05 + index * 0.012);
    const V = r.map((radius) => {
      const u = 1 / radius;
      return -u + 0.5 * u ** 2 - u ** 3 + 0.569 * u ** 4;
    });
    const base = potentialResult();
    const legacyVeff = {
      ...base,
      r,
      V_eff: V,
      meta: { ...base.meta, critical_points: { maxima: [], minima: [{ r: 0.8, V_eff: -1.03 }] } },
    };
    render(<LegacyNcPotentialPlot legacyVeff={legacyVeff} plotTheme={plotTheme} baseLayout={baseLayout} axisBase={axisBase} />);

    const { layout } = readLegacyPlot("legacy-potential-plot");
    const [bottom, top] = layout.yaxis.range;
    expect(bottom).toBeLessThan(-1.03);
    expect(top).toBeGreaterThan(0.1);
    expect(top).toBeLessThan(1);
    expect(layout.xaxis.title).toEqual({ text: "r" });
    expect(layout.yaxis.title).toEqual({ text: "V_eff(r)" });
    // O rótulo começa na linha tracejada da concentração de massa, para não ser cortado à esquerda.
    expect(layout.annotations[0]).toMatchObject({ x: layout.shapes[1].x0, xanchor: "left" });

    fireEvent.click(screen.getByRole("checkbox", { name: "Mostrar poço completo" }));
    const fullRange = readLegacyPlot("legacy-potential-plot").layout.yaxis.range;
    expect(fullRange[1]).toBeGreaterThan(Math.max(...V));
  });

  it("limita os pontos desenhados do potencial e usa só as pontas na linha de energia", () => {
    const r = Array.from({ length: 20000 }, (_, index) => 0.05 + index * 0.001);
    const legacyVeff = { ...potentialResult(), r, V_eff: r.map((radius) => -1 / radius) };
    render(<LegacyNcPotentialPlot legacyVeff={legacyVeff} plotTheme={plotTheme} baseLayout={baseLayout} axisBase={axisBase} />);

    const { layout, traces } = readLegacyPlot("legacy-potential-plot");
    expect(traces[0].x.length).toBeLessThanOrEqual(5000);
    expect(traces[0].x.at(-1)).toBe(r.at(-1));
    expect(traces[1].x).toEqual([r[0], r.at(-1)]);
    expect(traces[1].y).toEqual([0.1, 0.1]);
    expect(layout.xaxis.range).toEqual([0, r.at(-1)]);
  });

  it("resume os valores NC aplicados e inclui o motivo de término quando disponível", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();
    let summary = screen.getByTestId("legacy-applied-metadata");

    expect(summary.textContent).toMatch(/Tipo aplicado:\s*(corpo )?massiv[ao]/i);
    expect(summary.textContent).toMatch(/θ aplicado:\s*0\.05/i);
    expect(summary.textContent).toMatch(/rst utilizado:\s*12(?:\.0+)?/i);
    expect(summary.dataset.particle).toBe("massive");
    expect(summary.dataset.rst).toBe("12");

    apiMocks.orbit.mockResolvedValueOnce(
      orbitResult({ theta: 0.06, radius: 16, terminationReason: "capture_radius" }),
    );
    apiMocks.potential.mockResolvedValueOnce(potentialResult({ theta: 0.06, radius: 16 }));
    setNumberField(/^Parâmetro de não comutatividade/, 0.06);
    fireEvent.click(screen.getByRole("button", { name: "Gerar simulação" }));

    await waitFor(() => expect(apiMocks.potential).toHaveBeenCalledTimes(2));
    summary = screen.getByTestId("legacy-applied-metadata");
    expect(summary.textContent).toMatch(/Motivo de término:\s*capture_radius/i);
    expect(summary.dataset.terminationReason).toBe("capture_radius");
    expect(summary.textContent).toContain("fim: capture_radius");
  });

  it("usa legendas NC internas, transparentes, sem borda e com nomes curtos", async () => {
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
      bgcolor: "rgba(0,0,0,0)",
      borderwidth: 0,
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
      bgcolor: "rgba(0,0,0,0)",
      borderwidth: 0,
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

    expect(potential.traces.map((trace) => trace.name)).toEqual(["V_eff NC", "E", "máximos", "mínimos"]);
    expect(potential.layout.annotations[0].text).toBe("Concentração máxima");
    expect(orbit.traces.map((trace) => trace.name)).toEqual(["Trajetória NC", "Concentração máxima", "Centro"]);
    expect(orbit.traces.some((trace) => trace.type === "heatmap" || trace.name === "rho_theta")).toBe(false);
    expect(orbit.traces.find((trace) => trace.name === "Trajetória NC")).toMatchObject({
      type: "scatter",
      mode: "lines",
    });
    expect(orbit.traces.find((trace) => trace.name === "Concentração máxima")).toMatchObject({
      type: "scatter",
      mode: "lines",
      line: { width: 2, dash: "dot" },
    });
    expect(orbit.traces.find((trace) => trace.name === "Centro")).toMatchObject({
      type: "scatter",
      mode: "markers",
      x: [0],
      y: [0],
    });

    const glowShapes = orbit.layout.shapes.filter((shape) => shape.type === "circle" && shape.line?.width === 0);
    expect(glowShapes).toHaveLength(8);
    glowShapes.forEach((shape) => {
      expect(shape.layer).toBe("below");
      expect(shape.x0).toBe(-shape.x1);
      expect(shape.y0).toBe(-shape.y1);
      expect(shape.fillcolor).toMatch(/^rgba\(255, 158, 69, 0\.\d+\)$/);
    });
    expect(orbit.layout.shapes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "circle", line: expect.objectContaining({ width: 2, dash: "dash" }) }),
        expect.objectContaining({ type: "circle", line: expect.objectContaining({ width: 2, dash: "dot" }) }),
      ]),
    );
    expect(orbit.layout.annotations).toBeUndefined();
  });

  it("mostra E e L como principais para corpo massivo e mantém b nas opções avançadas", async () => {
    const { container } = render(<LegacyHarness />);
    await waitForInitialSimulation();

    const main = container.querySelector(".primary-parameters");
    const advanced = container.querySelector("#legacy-advanced-parameters");
    const toggle = screen.getByRole("button", { name: "Mostrar opções avançadas" });
    expect(main).toBeTruthy();
    expect(main.classList.contains("parameter-grid")).toBe(true);
    expect(advanced?.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("legacy-advanced-parameters");

    expect(within(main).getByLabelText(/Tipo de partícula/, { selector: "select" }).value).toBe("massive");
    expect(
      within(main).getByLabelText(/Parâmetro de não comutatividade/, { selector: 'input[type="number"]' }),
    ).toBeTruthy();
    expect(within(main).getByLabelText(/^Energia \(E\)/, { selector: 'input[type="number"]' })).toBeTruthy();
    expect(within(main).getByLabelText(/^Momento angular \(L\)/, { selector: 'input[type="number"]' })).toBeTruthy();
    expect(within(main).queryByLabelText(/Parâmetro de impacto/)).toBeNull();

    openLegacyAdvanced();
    const advancedGrid = advanced.matches(".advanced-parameters-grid")
      ? advanced
      : advanced.querySelector(".advanced-parameters-grid");
    expect(advancedGrid).toBeTruthy();
    expect(within(advanced).getByLabelText(/Parâmetro de impacto/, { selector: 'input[type="number"]' }).value).toBe("5");
    expect(within(advanced).queryByLabelText(/^Energia \(E\)/)).toBeNull();
    expect(within(advanced).queryByLabelText(/^Momento angular \(L\)/)).toBeNull();
  });

  it("alterna o tipo NC sem preset ou sobrescrita e move campos de compatibilidade entre os grupos", async () => {
    const { container } = render(<LegacyHarness />);
    await waitForInitialSimulation();
    const advanced = openLegacyAdvanced();
    const particle = screen.getByLabelText(/Tipo de partícula/, { selector: "select" });

    setNumberField(/^Energia \(E\)/, 0.27);
    setNumberField(/^Momento angular \(L\)/, 2.3);
    fireEvent.change(within(advanced).getByLabelText(/Parâmetro de impacto/, { selector: 'input[type="number"]' }), {
      target: { value: "6.5" },
    });
    fireEvent.change(particle, { target: { value: "photon" } });

    const photonMain = container.querySelector(".primary-parameters");
    expect(within(photonMain).getByLabelText(/Parâmetro de impacto/, { selector: 'input[type="number"]' }).value).toBe("6.5");
    expect(within(photonMain).queryByLabelText(/^Energia \(E\)/)).toBeNull();
    expect(within(photonMain).queryByLabelText(/^Momento angular \(L\)/)).toBeNull();
    expect(within(advanced).getByLabelText(/^Energia \(E\)/, { selector: 'input[type="number"]' }).value).toBe("0.27");
    expect(within(advanced).getByLabelText(/^Momento angular \(L\)/, { selector: 'input[type="number"]' }).value).toBe("2.3");

    fireEvent.change(within(photonMain).getByLabelText(/Parâmetro de impacto/, { selector: 'input[type="number"]' }), {
      target: { value: "7.5" },
    });
    fireEvent.change(particle, { target: { value: "massive" } });

    const massiveMain = container.querySelector(".primary-parameters");
    expect(within(massiveMain).getByLabelText(/^Energia \(E\)/, { selector: 'input[type="number"]' }).value).toBe("0.27");
    expect(within(massiveMain).getByLabelText(/^Momento angular \(L\)/, { selector: 'input[type="number"]' }).value).toBe("2.3");
    expect(within(advanced).getByLabelText(/Parâmetro de impacto/, { selector: 'input[type="number"]' }).value).toBe("7.5");
    expect(apiMocks.orbit).toHaveBeenCalledTimes(1);
    expect(apiMocks.potential).toHaveBeenCalledTimes(1);
  });

  it("associa ajudas curtas aos controles NC por aria-describedby", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();
    const advanced = openLegacyAdvanced();
    const controls = [
      [screen.getByLabelText(/Parâmetro de não comutatividade/, { selector: 'input[type="number"]' }), /correção não comutativa/i],
      [screen.getByLabelText(/^Energia \(E\)/, { selector: 'input[type="number"]' }), /nível de energia/i],
      [screen.getByLabelText(/^Momento angular \(L\)/, { selector: 'input[type="number"]' }), /movimento orbital/i],
      [within(advanced).getByLabelText(/Parâmetro de impacto/, { selector: 'input[type="number"]' }), /aproximação do fóton/i],
      [within(advanced).getByLabelText(/Limite de captura/, { selector: 'input[type="number"]' }), /trajetória.*raio/i],
      [within(advanced).getByLabelText(/Pontos usados na trajetória/, { selector: 'input[type="number"]' }), /curva mais suave/i],
      [within(advanced).getByLabelText(/Pontos usados no potencial/, { selector: 'input[type="number"]' }), /curva mais suave/i],
    ];

    controls.forEach(([control, expectedHelp]) => {
      const describedBy = control.getAttribute("aria-describedby");
      expect(describedBy).toBeTruthy();
      expect(document.getElementById(describedBy)?.textContent).toMatch(expectedHelp);
    });
  });

  it("preserva rst manual, envia-o somente no modo manual e mantém norbit no payload", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();
    let advanced = openLegacyAdvanced();
    let automaticRadius = within(advanced).getByRole("checkbox", { name: "Escolher automaticamente" });

    expect(automaticRadius.checked).toBe(true);
    expect(within(advanced).queryByLabelText(/Raio inicial \(rst\)/)).toBeNull();
    fireEvent.click(automaticRadius);
    fireEvent.change(within(advanced).getByLabelText(/Raio inicial \(rst\)/, { selector: 'input[type="number"]' }), {
      target: { value: "31" },
    });

    apiMocks.orbit.mockResolvedValueOnce(orbitResult({ radius: 31 }));
    apiMocks.potential.mockResolvedValueOnce(potentialResult({ radius: 31 }));
    closeLegacyAdvanced();
    fireEvent.click(screen.getByRole("button", { name: "Gerar simulação" }));
    await waitFor(() => expect(apiMocks.potential).toHaveBeenCalledTimes(2));
    expect(apiMocks.orbit.mock.calls[1][0]).toMatchObject({ rst: 31, norbit: 50 });
    expect(apiMocks.potential.mock.calls[1][0]).toMatchObject({ rst: 31 });

    advanced = openLegacyAdvanced();
    automaticRadius = within(advanced).getByRole("checkbox", { name: "Escolher automaticamente" });
    fireEvent.click(automaticRadius);
    expect(within(advanced).queryByLabelText(/Raio inicial \(rst\)/)).toBeNull();

    apiMocks.orbit.mockResolvedValueOnce(orbitResult({ radius: 12 }));
    apiMocks.potential.mockResolvedValueOnce(potentialResult({ radius: 12 }));
    closeLegacyAdvanced();
    fireEvent.click(screen.getByRole("button", { name: "Gerar simulação" }));
    await waitFor(() => expect(apiMocks.potential).toHaveBeenCalledTimes(3));
    expect(apiMocks.orbit.mock.calls[2][0]).not.toHaveProperty("rst");
    expect(apiMocks.orbit.mock.calls[2][0]).toHaveProperty("norbit", 50);
    expect(apiMocks.potential.mock.calls[2][0]).not.toHaveProperty("rst");

    advanced = openLegacyAdvanced();
    fireEvent.click(within(advanced).getByRole("checkbox", { name: "Escolher automaticamente" }));
    expect(within(advanced).getByLabelText(/Raio inicial \(rst\)/, { selector: 'input[type="number"]' }).value).toBe("31");
  });

  it("mantém E, L e b ocultos nos payloads de fóton sem enviar rst automático", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();
    const advanced = openLegacyAdvanced();

    setNumberField(/^Energia \(E\)/, 0.31);
    setNumberField(/^Momento angular \(L\)/, 2.2);
    fireEvent.change(within(advanced).getByLabelText(/Parâmetro de impacto/, { selector: 'input[type="number"]' }), {
      target: { value: "8" },
    });
    fireEvent.change(screen.getByLabelText(/Tipo de partícula/, { selector: "select" }), {
      target: { value: "photon" },
    });

    apiMocks.orbit.mockResolvedValueOnce(orbitResult({ particle: "photon", E: 0.31, L: 2.2, b: 8, radius: 40 }));
    apiMocks.potential.mockResolvedValueOnce(potentialResult({ particle: "photon", E: 0.31, L: 2.2, b: 8, radius: 40 }));
    closeLegacyAdvanced();
    fireEvent.click(screen.getByRole("button", { name: "Gerar simulação" }));

    await waitFor(() => expect(apiMocks.potential).toHaveBeenCalledTimes(2));
    expect(apiMocks.orbit.mock.calls[1][0]).toEqual({
      metric: "nc-legacy",
      particle: "photon",
      theta: 0.05,
      L: 2.2,
      E: 0.31,
      b: 8,
      norbit: 50,
      capture_radius: 2,
      n: 5000,
    });
    expect(apiMocks.potential.mock.calls[1][0]).toEqual({
      metric: "nc-legacy",
      particle: "photon",
      theta: 0.05,
      L: 2.2,
      E: 0.31,
      b: 8,
      r_min: 0.05,
      r_max: 40,
      n: 5000,
    });
    expect(apiMocks.orbit.mock.calls[1][0]).not.toHaveProperty("rst");
    expect(apiMocks.potential.mock.calls[1][0]).not.toHaveProperty("rst");
  });

  it("mantém os exemplos predefinidos dentro das opções avançadas e só os aplica por clique", async () => {
    const { container } = render(<LegacyHarness />);
    await waitForInitialSimulation();
    const main = container.querySelector(".primary-parameters");
    const advanced = container.querySelector("#legacy-advanced-parameters");

    expect(within(main).queryByRole("button", { name: /Carregar exemplo/ })).toBeNull();
    expect(advanced.hidden).toBe(true);
    expect(within(advanced).getByText("Exemplos predefinidos")).toBeTruthy();
    expect(within(advanced).getByText("Carregar um exemplo substitui os valores ainda não aplicados.")).toBeTruthy();

    openLegacyAdvanced();
    expect(within(advanced).getByRole("button", { name: "Carregar exemplo massivo" })).toBeTruthy();
    const photonPreset = within(advanced).getByRole("button", { name: "Carregar exemplo de fóton" });
    fireEvent.click(screen.getByLabelText(/Tipo de partícula/, { selector: "select" }));
    expect(screen.getByLabelText(/Tipo de partícula/, { selector: "select" }).value).toBe("massive");
    expect(apiMocks.orbit).toHaveBeenCalledTimes(1);

    fireEvent.click(photonPreset);
    expect(screen.getByLabelText(/Tipo de partícula/, { selector: "select" }).value).toBe("photon");
    expect(within(advanced).getByLabelText(/Pontos usados na trajetória/, { selector: 'input[type="number"]' }).value).toBe("2000");
    expect(apiMocks.orbit).toHaveBeenCalledTimes(1);
    expect(apiMocks.potential).toHaveBeenCalledTimes(1);
  });

  it("usa um clique e o mesmo snapshot para órbita e potencial, com loading coordenado", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();

    setNumberField(/^Parâmetro de não comutatividade/, 0.08);
    setNumberField(/^Momento angular \(L\)/, 1.5);
    setNumberField(/^Energia \(E\)/, 0.2);

    expect(apiMocks.orbit).toHaveBeenCalledTimes(1);
    expect(apiMocks.potential).toHaveBeenCalledTimes(1);

    const nextOrbit = deferred();
    const nextPotential = deferred();
    apiMocks.orbit.mockImplementationOnce(() => nextOrbit.promise);
    apiMocks.potential.mockImplementationOnce(() => nextPotential.promise);

    const generateButton = screen.getByRole("button", { name: "Gerar simulação" });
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
    setNumberField(/^Parâmetro de não comutatividade/, 0.09);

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
      n: 5000,
    });

    await act(async () => {
      nextPotential.resolve(potentialResult({ theta: 0.08, L: 1.5, E: 0.2, radius: 18 }));
      await nextPotential.promise;
    });

    await waitFor(() => {
      expect(parameterCard?.getAttribute("aria-busy")).toBe("false");
      expect(screen.getByRole("button", { name: "Gerar simulação" }).disabled).toBe(false);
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
    openLegacyAdvanced();
    fireEvent.click(screen.getByRole("button", { name: "Carregar exemplo de fóton" }));
    fireEvent.click(screen.getByRole("button", { name: "Gerar simulação" }));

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
      n: 5000,
    });

    const fullWell = screen.getByRole("checkbox", { name: "Mostrar poço completo" });
    fireEvent.click(fullWell);
    expect(fullWell.checked).toBe(true);
    expect(screen.getByText(/^Escala completa: mínimo e máximo reais da curva/)).toBeTruthy();
  });

  it("mostra falha da órbita, ainda solicita o potencial e preserva o último par válido", async () => {
    render(<LegacyHarness />);
    await waitForInitialSimulation();

    const oldOrbit = screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x");
    const oldPotential = screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x");
    apiMocks.orbit.mockRejectedValueOnce(new Error("serviço orbital indisponível"));
    apiMocks.potential.mockResolvedValueOnce(potentialResult({ theta: 0.06, radius: 16 }));
    setNumberField(/^Parâmetro de não comutatividade/, 0.06);

    fireEvent.click(screen.getByRole("button", { name: "Gerar simulação" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Órbita não comutativa: serviço orbital indisponível");
    expect(apiMocks.potential).toHaveBeenCalledTimes(2);
    expect(apiMocks.potential.mock.calls[1][0]).not.toHaveProperty("r_max");
    expect(screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x")).toBe(oldOrbit);
    expect(screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x")).toBe(oldPotential);
    expect(screen.getByRole("heading", { level: 3, name: "Parâmetros" }).closest("article")?.textContent).toContain(
      "rst = 12.000",
    );
    expect(screen.getByRole("button", { name: "Gerar simulação" }).disabled).toBe(false);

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
    setNumberField(/^Parâmetro de não comutatividade/, 0.07);

    fireEvent.click(screen.getByRole("button", { name: "Gerar simulação" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Potencial não comutativo: serviço de potencial indisponível");
    expect(screen.getByTestId("legacy-orbit-plot").getAttribute("data-primary-x")).toBe(oldOrbit);
    expect(screen.getByTestId("legacy-potential-plot").getAttribute("data-primary-x")).toBe(oldPotential);
    expect(screen.getByRole("heading", { level: 3, name: "Parâmetros" }).closest("article")?.textContent).toContain(
      "rst = 12.000",
    );
    expect(screen.getByRole("button", { name: "Gerar simulação" }).disabled).toBe(false);
  });
});

// @vitest-environment jsdom

import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import { simulateOrbit } from "./api/simulate";
import { fetchVeff } from "./api/veff";
import { useSchwarzschildSimulation } from "./hooks/useSchwarzschildSimulation";

vi.mock("./api/simulate", () => ({
  simulateOrbit: vi.fn(),
}));

vi.mock("./api/veff", () => ({
  fetchVeff: vi.fn(),
}));

vi.mock("./hooks/useLegacyNcSimulation", () => ({
  useLegacyNcSimulation: () => ({}),
}));

vi.mock("./lib/plotly", () => ({
  Plotly: { Plots: { resize: vi.fn() } },
  Plot: ({ data, layout }) => {
    const testId = layout.title.startsWith("Potencial") ? "potential-plot" : "orbit-plot";
    return <output data-testid={testId} data-plot={JSON.stringify({ data, layout })} />;
  },
}));

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function orbitResult(marker) {
  return {
    r: [20, 10],
    phi: [0, 1],
    x: [0, marker],
    y: [0, marker * 2],
    meta: { points_returned: 2, captured: false, marker },
  };
}

function potentialResult(marker) {
  return {
    r: [2.1, 5, 10],
    U_eff: [marker, marker + 0.1, marker + 0.2],
    V_eff2: [marker + 1, marker + 1.1, marker + 1.2],
    meta: { n: 3, marker },
  };
}

function readPlot(testId) {
  return JSON.parse(screen.getByTestId(testId).dataset.plot);
}

// Contornos da órbita (horizonte e esfera de fótons), sem as camadas do brilho em volta do horizonte.
function orbitOutlines(plot) {
  return plot.layout.shapes.filter((shape) => shape.line?.width !== 0);
}

function numberInput(label) {
  return screen.getByLabelText(label, { selector: 'input[type="number"]' });
}

function generateButton() {
  return screen.getByRole("button", { name: /Gerar simulação/i });
}

function openClassicAdvanced() {
  const toggle = screen.getByRole("button", { name: "Mostrar opções avançadas" });
  fireEvent.click(toggle);
  expect(screen.getByRole("button", { name: "Ocultar opções avançadas" }).getAttribute("aria-expanded")).toBe("true");
  return document.querySelector("#classic-advanced-parameters");
}

function closeClassicAdvanced() {
  fireEvent.click(screen.getByRole("button", { name: "Ocultar opções avançadas" }));
  expect(screen.getByRole("button", { name: "Mostrar opções avançadas" }).getAttribute("aria-expanded")).toBe("false");
}

async function waitForInitialSimulation() {
  await waitFor(() => expect(screen.getByTestId("applied-metadata")).toBeTruthy());
  expect(simulateOrbit).toHaveBeenCalledTimes(1);
  expect(fetchVeff).toHaveBeenCalledTimes(1);
}

describe("simulacao classica atomica", () => {
  beforeEach(() => {
    simulateOrbit.mockReset();
    fetchVeff.mockReset();
    simulateOrbit.mockImplementation((payload) => Promise.resolve(orbitResult(payload.M)));
    fetchVeff.mockImplementation((payload) => Promise.resolve(potentialResult(payload.M)));
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("executa e exibe a simulacao inicial uma unica vez sob StrictMode", async () => {
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    await waitForInitialSimulation();

    const potential = readPlot("potential-plot");
    const orbit = readPlot("orbit-plot");
    expect(potential.data.find((trace) => trace.name === "U_eff(r)").y).toEqual([1, 1.1, 1.2]);
    expect(orbit.data.find((trace) => trace.name === "trajetória").x).toEqual([0, 1]);
    expect(potential.layout.shapes.map((shape) => shape.x0)).toEqual([2, 3]);
  });

  it("mantém as legendas clássicas compactas, transparentes e sem borda", async () => {
    render(<App />);
    await waitForInitialSimulation();

    const potential = readPlot("potential-plot");
    const orbit = readPlot("orbit-plot");

    expect(potential.layout.legend).toMatchObject({
      orientation: "v",
      x: 0.98,
      y: 0.98,
      xanchor: "right",
      yanchor: "top",
      bgcolor: "rgba(0,0,0,0)",
      borderwidth: 0,
      font: { size: 11, color: "#e9ddd1" },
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
      font: { size: 11, color: "#e9ddd1" },
    });

    for (const plot of [potential, orbit]) {
      expect(plot.layout.legend.x).toBeGreaterThanOrEqual(0);
      expect(plot.layout.legend.x).toBeLessThanOrEqual(1);
      expect(plot.layout.legend.y).toBeGreaterThanOrEqual(0);
      expect(plot.layout.legend.y).toBeLessThanOrEqual(1);
      expect(plot.layout.margin).toEqual({ l: 48, r: 14, t: 32, b: 42 });
      expect(plot.layout.xaxis.automargin).toBe(true);
      expect(plot.layout.yaxis.automargin).toBe(true);
    }

    expect(potential.data.map((trace) => trace.name)).toEqual(expect.arrayContaining(["U_eff(r)", "Ebar", "extremos"]));
    expect(orbit.data.map((trace) => trace.name)).toEqual(["trajetória", "início", "fim", "BH"]);
  });

  it("dá títulos aos eixos no formato do Plotly 3 e mantém a linha de energia dentro da escala", async () => {
    render(<App />);
    await waitForInitialSimulation();

    const potential = readPlot("potential-plot");
    const orbit = readPlot("orbit-plot");
    expect(potential.layout.xaxis.title).toEqual({ text: "r" });
    expect(potential.layout.yaxis.title).toEqual({ text: "U_eff" });
    expect(orbit.layout.xaxis.title).toEqual({ text: "x" });
    expect(orbit.layout.yaxis.title).toEqual({ text: "y" });

    const energy = potential.data.find((trace) => trace.name === "Ebar").y[0];
    const [bottom, top] = potential.layout.yaxis.range;
    expect(energy).toBe(1.05);
    expect(bottom).toBeLessThan(energy);
    expect(top).toBeGreaterThan(energy);

    // Horizonte em preto com um brilho âmbar em volta, mais forte perto da borda.
    const glow = orbit.layout.shapes.filter((shape) => shape.line?.width === 0);
    expect(glow.length).toBeGreaterThan(0);
    glow.forEach((shape) => {
      expect(shape).toMatchObject({ type: "circle", layer: "below" });
      expect(shape.fillcolor).toMatch(/^rgba\(255, 158, 69, 0\.\d+\)$/);
      expect(shape.x1).toBeGreaterThan(2);
    });
    expect(orbitOutlines(orbit)[0]).toMatchObject({ x1: 2, fillcolor: "#000000", layer: "below" });
  });

  it("apresenta um resumo clássico legível sem perder os dados técnicos aplicados", async () => {
    render(<App />);
    await waitForInitialSimulation();
    const summary = screen.getByTestId("applied-metadata");

    expect(summary.textContent).toMatch(/Partícula:\s*(corpo )?massiv[ao]/i);
    expect(summary.textContent).toMatch(/Horizonte:\s*2(?:\.0+)?M?/i);
    expect(Number(summary.dataset.impactParameter)).toBeCloseTo(4.2 / Math.sqrt(3.1));
    expect(summary.textContent).toMatch(/b:\s*2\.385/i);
    expect(summary.textContent).toMatch(/Energia aplicada:\s*1\.05/i);
    expect(summary.dataset.particle).toBe("massive");
    expect(Number(summary.dataset.phiMax)).toBeCloseTo(12 * Math.PI);
    expect(summary.dataset.turns).toBe("6");
    expect(summary.textContent).toContain("phi_max = 37.699");
    expect(summary.textContent).toContain("turns = 6");
  });

  it("separa os parâmetros clássicos principais das opções avançadas fechadas por padrão", async () => {
    const { container } = render(<App />);
    await waitForInitialSimulation();

    const main = container.querySelector("#classic-panel .primary-parameters");
    const advanced = container.querySelector("#classic-advanced-parameters");
    const toggle = screen.getByRole("button", { name: "Mostrar opções avançadas" });

    expect(main).toBeTruthy();
    expect(main.classList.contains("parameter-grid")).toBe(true);
    expect(advanced).toBeTruthy();
    expect(advanced.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("classic-advanced-parameters");

    expect(within(main).getByLabelText(/Tipo de partícula/, { selector: "select" })).toBeTruthy();
    for (const label of [
      /Massa do buraco negro/,
      /Energia reduzida/,
      /Momento angular/,
      /Raio inicial/,
      /Número máximo de voltas/i,
    ]) {
      expect(within(main).getByLabelText(label, { selector: 'input[type="number"]' })).toBeTruthy();
    }
    const direction = within(main).getByLabelText(/Sentido inicial/, { selector: "select" });
    expect([...direction.options].map(({ textContent, value }) => [textContent, value])).toEqual([
      ["Aproximando-se", "in"],
      ["Afastando-se", "out"],
    ]);
    expect(within(main).queryByLabelText(/Pontos usados na trajetória/)).toBeNull();
    expect(within(main).queryByRole("checkbox", { name: /Usar Ebar/i })).toBeNull();

    openClassicAdvanced();
    const advancedGrid = advanced.matches(".advanced-parameters-grid")
      ? advanced
      : advanced.querySelector(".advanced-parameters-grid");
    expect(advanced.hidden).toBe(false);
    expect(advancedGrid).toBeTruthy();
    expect(within(advanced).getByRole("checkbox", { name: /Usar Ebar/i })).toBeTruthy();
    expect(
      within(advanced).getByRole("checkbox", {
        name: /Ajustar automaticamente o intervalo do potencial/i,
      }),
    ).toBeTruthy();
    expect(within(advanced).getByLabelText(/Pontos usados na trajetória/)).toBeTruthy();
    expect(within(advanced).getByLabelText(/Pontos usados no potencial/)).toBeTruthy();
    expect(within(advanced).queryByLabelText(/r_min/i)).toBeNull();
    expect(within(advanced).queryByLabelText(/r_max/i)).toBeNull();
  });

  it("renderiza a faixa manual somente com o ajuste automático desligado e preserva seus valores", async () => {
    render(<App />);
    await waitForInitialSimulation();
    const advanced = openClassicAdvanced();
    const automaticRange = within(advanced).getByRole("checkbox", {
      name: /Ajustar automaticamente o intervalo do potencial/i,
    });

    expect(automaticRange.checked).toBe(true);
    expect(within(advanced).queryByLabelText(/r_min/i)).toBeNull();
    expect(within(advanced).queryByLabelText(/r_max/i)).toBeNull();

    fireEvent.click(automaticRange);
    const minimum = within(advanced).getByLabelText(/r_min/i, { selector: 'input[type="number"]' });
    const maximum = within(advanced).getByLabelText(/r_max/i, { selector: 'input[type="number"]' });
    fireEvent.change(minimum, { target: { value: "2.75" } });
    fireEvent.change(maximum, { target: { value: "75" } });

    fireEvent.click(automaticRange);
    expect(within(advanced).queryByLabelText(/r_min/i)).toBeNull();
    expect(within(advanced).queryByLabelText(/r_max/i)).toBeNull();

    fireEvent.click(automaticRange);
    expect(within(advanced).getByLabelText(/r_min/i, { selector: 'input[type="number"]' }).value).toBe("2.75");
    expect(within(advanced).getByLabelText(/r_max/i, { selector: 'input[type="number"]' }).value).toBe("75");
    expect(simulateOrbit).toHaveBeenCalledTimes(1);
    expect(fetchVeff).toHaveBeenCalledTimes(1);
  });

  it("adapta a energia clássica ao tipo sem sobrescrever valores ou destacar Ebar para fóton", async () => {
    render(<App />);
    await waitForInitialSimulation();
    const advanced = openClassicAdvanced();
    const reducedEnergy = numberInput(/Energia reduzida/);
    const energyHelp = document.getElementById(reducedEnergy.getAttribute("aria-describedby"));

    expect(energyHelp?.textContent).toMatch(/energia/i);
    fireEvent.click(within(advanced).getByRole("checkbox", { name: /Usar Ebar/i }));
    fireEvent.change(numberInput(/Energia relativística/), { target: { value: "2" } });
    fireEvent.change(numberInput(/Momento angular/), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText(/Tipo de partícula/), { target: { value: "photon" } });

    expect(numberInput(/Energia do fóton/).value).toBe("2");
    expect(numberInput(/Momento angular/).value).toBe("5");
    expect(within(advanced).queryByRole("checkbox", { name: /Usar Ebar/i })).toBeNull();
    expect(screen.getByText(/b\s*=\s*L\s*\/\s*E/i, { selector: "output" }).textContent).toMatch(/2\.5/);

    fireEvent.change(screen.getByLabelText(/Tipo de partícula/), { target: { value: "massive" } });
    expect(numberInput(/Energia relativística/).value).toBe("2");
    expect(numberInput(/Momento angular/).value).toBe("5");
    expect(within(advanced).getByRole("checkbox", { name: /Usar Ebar/i }).checked).toBe(false);
    expect(simulateOrbit).toHaveBeenCalledTimes(1);
    expect(fetchVeff).toHaveBeenCalledTimes(1);
  });

  it("editar M altera apenas o campo, sem mover horizonte, esfera ou fazer requisicoes", async () => {
    render(<App />);
    await waitForInitialSimulation();
    const plotBefore = screen.getByTestId("potential-plot").dataset.plot;

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "2" } });

    expect(numberInput(/Massa do buraco negro/).value).toBe("2");
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(plotBefore);
    expect(readPlot("potential-plot").layout.shapes.map((shape) => shape.x0)).toEqual([2, 3]);
    expect(orbitOutlines(readPlot("orbit-plot")).map((shape) => shape.x1)).toEqual([2, 3]);
    expect(simulateOrbit).toHaveBeenCalledTimes(1);
    expect(fetchVeff).toHaveBeenCalledTimes(1);
  });

  it("editar L e energia preserva extremos, linha de energia e escala vertical", async () => {
    render(<App />);
    await waitForInitialSimulation();
    const before = readPlot("potential-plot");
    const extremaBefore = before.data.find((trace) => trace.name === "extremos");
    const energyBefore = before.data.find((trace) => trace.name === "Ebar");

    fireEvent.change(numberInput(/Momento angular/), { target: { value: "8" } });
    fireEvent.change(numberInput(/Energia/), { target: { value: "0.2" } });

    const after = readPlot("potential-plot");
    expect(numberInput(/Momento angular/).value).toBe("8");
    expect(numberInput(/Energia/).value).toBe("0.2");
    expect(extremaBefore).toBeTruthy();
    expect(energyBefore).toBeTruthy();
    expect(after.data.find((trace) => trace.name === "extremos")).toEqual(extremaBefore);
    expect(after.data.find((trace) => trace.name === "Ebar")).toEqual(energyBefore);
    expect(after.layout.yaxis.range).toEqual(before.layout.yaxis.range);
    expect(simulateOrbit).toHaveBeenCalledTimes(1);
    expect(fetchVeff).toHaveBeenCalledTimes(1);
  });

  it("editar particula, voltas, autoRange e useEnergyParam preserva todo resultado aplicado", async () => {
    render(<App />);
    await waitForInitialSimulation();
    openClassicAdvanced();
    const potentialBefore = screen.getByTestId("potential-plot").dataset.plot;
    const orbitBefore = screen.getByTestId("orbit-plot").dataset.plot;
    const metadataBefore = screen.getByTestId("applied-metadata").textContent;

    fireEvent.click(screen.getByRole("checkbox", { name: /Usar Ebar/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Ajustar automaticamente o intervalo do potencial/i }));
    fireEvent.change(screen.getByLabelText(/Tipo de partícula/), { target: { value: "photon" } });
    fireEvent.change(numberInput(/Número máximo de voltas/i), { target: { value: "12" } });

    expect(screen.getByLabelText(/Tipo de partícula/).value).toBe("photon");
    expect(numberInput(/Número máximo de voltas/i).value).toBe("12");
    expect(screen.getByRole("checkbox", { name: /Ajustar automaticamente o intervalo do potencial/i }).checked).toBe(false);
    expect(screen.queryByRole("checkbox", { name: /Usar Ebar/i })).toBeNull();
    expect(screen.getByText("Massiva")).toBeTruthy();
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialBefore);
    expect(screen.getByTestId("orbit-plot").dataset.plot).toBe(orbitBefore);
    expect(screen.getByTestId("applied-metadata").textContent).toBe(metadataBefore);
    expect(readPlot("potential-plot").data.some((trace) => trace.name === "Ebar")).toBe(true);
    expect(readPlot("potential-plot").data.some((trace) => trace.name === "extremos")).toBe(true);
    expect(simulateOrbit).toHaveBeenCalledTimes(1);
    expect(fetchVeff).toHaveBeenCalledTimes(1);
  });

  it("editar os demais campos do formulario tambem nao dispara requisicoes", async () => {
    render(<App />);
    await waitForInitialSimulation();
    openClassicAdvanced();

    fireEvent.change(numberInput(/Raio inicial/), { target: { value: "25" } });
    fireEvent.change(screen.getByLabelText(/Sentido inicial/), { target: { value: "out" } });
    fireEvent.change(numberInput(/Pontos usados na trajetória/), { target: { value: "5000" } });
    fireEvent.change(numberInput(/Pontos usados no potencial/), { target: { value: "3000" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /Ajustar automaticamente o intervalo do potencial/i }));
    fireEvent.change(numberInput(/^r_min/), { target: { value: "2.5" } });
    fireEvent.change(numberInput(/^r_max/), { target: { value: "80" } });

    expect(numberInput(/Raio inicial/).value).toBe("25");
    expect(screen.getByLabelText(/Sentido inicial/).value).toBe("out");
    expect(numberInput(/Pontos usados na trajetória/).value).toBe("5000");
    expect(numberInput(/Pontos usados no potencial/).value).toBe("3000");
    expect(numberInput(/^r_min/).value).toBe("2.5");
    expect(numberInput(/^r_max/).value).toBe("80");
    await act(async () => Promise.resolve());
    expect(simulateOrbit).toHaveBeenCalledTimes(1);
    expect(fetchVeff).toHaveBeenCalledTimes(1);
  });

  it("aplica useEnergyParam e faixa manual juntas mesmo quando a orbita termina primeiro", async () => {
    render(<App />);
    await waitForInitialSimulation();
    openClassicAdvanced();
    const potentialBefore = screen.getByTestId("potential-plot").dataset.plot;
    const orbitBefore = screen.getByTestId("orbit-plot").dataset.plot;
    const metadataBefore = screen.getByTestId("applied-metadata").textContent;
    const nextOrbit = deferred();
    const nextPotential = deferred();
    simulateOrbit.mockImplementationOnce(() => nextOrbit.promise);
    fetchVeff.mockImplementationOnce(() => nextPotential.promise);

    fireEvent.click(screen.getByRole("checkbox", { name: /Usar Ebar/i }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Ajustar automaticamente o intervalo do potencial/i }));
    fireEvent.change(numberInput(/Energia/), { target: { value: "2" } });
    fireEvent.change(numberInput(/^r_min/), { target: { value: "2.5" } });
    fireEvent.change(numberInput(/^r_max/), { target: { value: "25" } });
    closeClassicAdvanced();
    fireEvent.click(generateButton());

    await waitFor(() => expect(simulateOrbit).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(fetchVeff).toHaveBeenCalledTimes(2));
    expect(simulateOrbit.mock.calls[1][0].E).toBe(2);
    expect(fetchVeff.mock.calls[1][0]).toMatchObject({ E: 2, r_min: 2.5, r_max: 25 });

    await act(async () => {
      nextOrbit.resolve(orbitResult(40));
      await Promise.resolve();
    });
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialBefore);
    expect(screen.getByTestId("orbit-plot").dataset.plot).toBe(orbitBefore);
    expect(screen.getByTestId("applied-metadata").textContent).toBe(metadataBefore);
    expect(screen.getByTestId("pending-changes")).toBeTruthy();

    await act(async () => {
      nextPotential.resolve(potentialResult(40));
      await Promise.resolve();
    });
    await waitFor(() => expect(readPlot("potential-plot").layout.uirevision).toBe(2));
    expect(readPlot("potential-plot").data.find((trace) => trace.name === "Ebar").y).toEqual([1.5, 1.5, 1.5]);
    expect(readPlot("orbit-plot").data.find((trace) => trace.name === "trajetória").x).toEqual([0, 40]);
    expect(screen.getByTestId("applied-metadata").textContent).toContain("Ebar = 1.500");
    expect(screen.queryByTestId("pending-changes")).toBeNull();
  });

  it("aplica tipo foton, rotulo k, marcadores e bcrit somente depois de Gerar", async () => {
    render(<App />);
    await waitForInitialSimulation();
    const potentialBefore = screen.getByTestId("potential-plot").dataset.plot;

    fireEvent.change(screen.getByLabelText(/Tipo de partícula/), { target: { value: "photon" } });
    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "2" } });
    fireEvent.change(numberInput(/Energia/), { target: { value: "2" } });
    fireEvent.change(numberInput(/Momento angular/), { target: { value: "4" } });

    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialBefore);
    expect(screen.getByText("Massiva")).toBeTruthy();
    fireEvent.click(generateButton());
    await waitFor(() => expect(readPlot("potential-plot").layout.uirevision).toBe(2));

    const potential = readPlot("potential-plot");
    expect(simulateOrbit.mock.calls[1][0]).toMatchObject({ particle: "photon", M: 2, E: 2, L: 4 });
    expect(fetchVeff.mock.calls[1][0]).toMatchObject({ particle: "photon", M: 2, E: 2, L: 4 });
    expect(potential.data.find((trace) => trace.name === "k").y).toEqual([0.25, 0.25, 0.25]);
    expect(potential.data.some((trace) => trace.name === "extremos")).toBe(false);
    expect(potential.layout.yaxis.range).toBeUndefined();
    expect(potential.layout.shapes.map((shape) => shape.x0)).toEqual([4, 6]);
    expect(screen.getByTestId("applied-metadata").textContent).toContain("b_crit ~= 10.392");
    expect(screen.getByText("Fóton", { selector: ".info-badge" })).toBeTruthy();
  });

  it("usa um unico snapshot e aplica potencial, orbita e metadados somente apos ambos terem sucesso", async () => {
    render(<App />);
    await waitForInitialSimulation();
    openClassicAdvanced();
    const potentialBefore = screen.getByTestId("potential-plot").dataset.plot;
    const orbitBefore = screen.getByTestId("orbit-plot").dataset.plot;
    const metadataBefore = screen.getByTestId("applied-metadata").textContent;
    const nextOrbit = deferred();
    const nextPotential = deferred();
    simulateOrbit.mockImplementationOnce(() => nextOrbit.promise);
    fetchVeff.mockImplementationOnce(() => nextPotential.promise);

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "2" } });
    fireEvent.change(numberInput(/Momento angular/), { target: { value: "5" } });
    fireEvent.change(numberInput(/Energia/), { target: { value: "1.2" } });
    fireEvent.change(numberInput(/Raio inicial/), { target: { value: "15" } });
    fireEvent.change(screen.getByLabelText(/Sentido inicial/), { target: { value: "out" } });
    fireEvent.change(numberInput(/Número máximo de voltas/i), { target: { value: "8" } });
    fireEvent.change(numberInput(/Pontos usados na trajetória/), { target: { value: "1200" } });
    fireEvent.change(numberInput(/Pontos usados no potencial/), { target: { value: "700" } });
    fireEvent.click(generateButton());

    await waitFor(() => expect(simulateOrbit).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(fetchVeff).toHaveBeenCalledTimes(2));
    const orbitPayload = simulateOrbit.mock.calls[1][0];
    const potentialPayload = fetchVeff.mock.calls[1][0];
    expect(orbitPayload).toEqual({
      metric: "schwarzschild",
      particle: "massive",
      M: 2,
      E: expect.any(Number),
      L: 5,
      r0: 15,
      radial_sign: "out",
      phi_max: 16 * Math.PI,
      n: 1200,
    });
    expect(potentialPayload).toEqual({
      metric: "schwarzschild",
      particle: "massive",
      M: 2,
      E: expect.any(Number),
      L: 5,
      r_min: 4.1,
      r_max: 60,
      n: 700,
    });
    expect(orbitPayload.E).toBeCloseTo(Math.sqrt(3.4));
    expect(potentialPayload.E).toBe(orbitPayload.E);
    expect(orbitPayload.phi_max).toBeCloseTo(16 * Math.PI);
    expect(potentialPayload.r_min).toBeCloseTo(4.1);
    expect(potentialPayload.r_max).toBeCloseTo(60);

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "3" } });
    expect(orbitPayload.M).toBe(2);
    expect(potentialPayload.M).toBe(2);

    await act(async () => {
      nextPotential.resolve(potentialResult(20));
      await Promise.resolve();
    });
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialBefore);
    expect(screen.getByTestId("orbit-plot").dataset.plot).toBe(orbitBefore);
    expect(screen.getByTestId("applied-metadata").textContent).toBe(metadataBefore);

    await act(async () => {
      nextOrbit.resolve(orbitResult(20));
      await Promise.resolve();
    });
    await waitFor(() => expect(readPlot("potential-plot").layout.uirevision).toBe(2));

    const appliedPotential = readPlot("potential-plot");
    expect(appliedPotential.data.find((trace) => trace.name === "U_eff(r)").y).toEqual([20, 20.1, 20.2]);
    expect(appliedPotential.data.find((trace) => trace.name === "Ebar").y).toEqual([1.2, 1.2, 1.2]);
    expect(appliedPotential.data.some((trace) => trace.name === "extremos")).toBe(false);
    expect(readPlot("orbit-plot").data.find((trace) => trace.name === "trajetória").x).toEqual([0, 20]);
    expect(appliedPotential.layout.shapes.map((shape) => shape.x0)).toEqual([4, 6]);
    expect(orbitOutlines(readPlot("orbit-plot")).map((shape) => shape.x1)).toEqual([4, 6]);
    expect(readPlot("orbit-plot").layout.uirevision).toBe(2);
    expect(screen.getByTestId("applied-metadata").textContent).toContain("phi_max = 50.265");
    expect(screen.getByTestId("applied-metadata").textContent).toContain("turns = 8");
    expect(screen.getByTestId("applied-metadata").textContent).toContain("Ebar = 1.200");
    expect(screen.getByTestId("pending-changes").textContent).toMatch(/alterações não aplicadas/i);
  });

  it("descarta explicitamente uma resposta antiga que termina depois da geracao mais recente", async () => {
    const runPromises = [];
    function HookHarness({ onRun }) {
      const simulation = useSchwarzschildSimulation();
      const state = {
        draftM: simulation.draftParams.M,
        appliedM: simulation.appliedSimulation?.params.M ?? null,
        generationId: simulation.appliedSimulation?.generationId ?? 0,
        orbitMarker: simulation.appliedSimulation?.orbit.meta.marker ?? null,
        potentialMarker: simulation.appliedSimulation?.potential.meta.marker ?? null,
        orbitErr: simulation.orbitErr,
        potentialErr: simulation.potentialErr,
        loading: simulation.orbitLoading || simulation.potentialLoading,
      };

      return (
        <div>
          <button onClick={() => simulation.setDraftParams((params) => ({ ...params, M: 2 }))}>draft 2</button>
          <button onClick={() => simulation.setDraftParams((params) => ({ ...params, M: 3 }))}>draft 3</button>
          <button onClick={() => onRun(simulation.runSimulation())}>run hook</button>
          <output data-testid="hook-state">{JSON.stringify(state)}</output>
        </div>
      );
    }
    const readHookState = () => JSON.parse(screen.getByTestId("hook-state").textContent);

    render(<HookHarness onRun={(promise) => runPromises.push(promise)} />);
    await waitFor(() => expect(readHookState().appliedM).toBe(1));

    const oldOrbit = deferred();
    const oldPotential = deferred();
    const newOrbit = deferred();
    const newPotential = deferred();
    simulateOrbit.mockImplementationOnce(() => oldOrbit.promise).mockImplementationOnce(() => newOrbit.promise);
    fetchVeff.mockImplementationOnce(() => oldPotential.promise).mockImplementationOnce(() => newPotential.promise);

    fireEvent.click(screen.getByRole("button", { name: "draft 2" }));
    await waitFor(() => expect(readHookState().draftM).toBe(2));
    fireEvent.click(screen.getByRole("button", { name: "run hook" }));
    await waitFor(() => expect(simulateOrbit).toHaveBeenCalledTimes(2));

    await act(async () => {
      oldPotential.resolve(potentialResult(20));
      await Promise.resolve();
    });
    expect(readHookState().appliedM).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "draft 3" }));
    await waitFor(() => expect(readHookState().draftM).toBe(3));
    fireEvent.click(screen.getByRole("button", { name: "run hook" }));
    await waitFor(() => expect(simulateOrbit).toHaveBeenCalledTimes(3));

    await act(async () => {
      newPotential.resolve(potentialResult(30));
      newOrbit.resolve(orbitResult(30));
      await runPromises[1];
    });
    expect(readHookState()).toMatchObject({
      appliedM: 3,
      generationId: 3,
      orbitMarker: 30,
      potentialMarker: 30,
      orbitErr: "",
      potentialErr: "",
      loading: false,
    });

    await act(async () => {
      oldOrbit.resolve(orbitResult(20));
      await runPromises[0];
    });

    expect(readHookState()).toMatchObject({
      appliedM: 3,
      generationId: 3,
      orbitMarker: 30,
      potentialMarker: 30,
      orbitErr: "",
      potentialErr: "",
      loading: false,
    });
  });

  it("preserva o par anterior e nao aplica potencial novo quando a orbita falha", async () => {
    render(<App />);
    await waitForInitialSimulation();
    const potentialBefore = screen.getByTestId("potential-plot").dataset.plot;
    const orbitBefore = screen.getByTestId("orbit-plot").dataset.plot;
    const metadataBefore = screen.getByTestId("applied-metadata").textContent;
    const nextOrbit = deferred();
    const nextPotential = deferred();
    simulateOrbit.mockImplementationOnce(() => nextOrbit.promise);
    fetchVeff.mockImplementationOnce(() => nextPotential.promise);

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "2" } });
    fireEvent.click(generateButton());
    await waitFor(() => expect(fetchVeff).toHaveBeenCalledTimes(2));

    await act(async () => {
      nextPotential.resolve(potentialResult(20));
      await Promise.resolve();
    });
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialBefore);
    expect(screen.getByTestId("orbit-plot").dataset.plot).toBe(orbitBefore);
    expect(screen.getByTestId("applied-metadata").textContent).toBe(metadataBefore);
    expect(screen.getByTestId("pending-changes")).toBeTruthy();

    await act(async () => {
      nextOrbit.reject(new Error("falha controlada na orbita"));
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText(/falha controlada na orbita/)).toBeTruthy());
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialBefore);
    expect(screen.getByTestId("orbit-plot").dataset.plot).toBe(orbitBefore);
    expect(screen.getByTestId("applied-metadata").textContent).toBe(metadataBefore);
    expect(screen.getByTestId("pending-changes")).toBeTruthy();
  });

  it("preserva o par anterior e nao aplica orbita nova quando o potencial falha", async () => {
    render(<App />);
    await waitForInitialSimulation();
    const potentialBefore = screen.getByTestId("potential-plot").dataset.plot;
    const orbitBefore = screen.getByTestId("orbit-plot").dataset.plot;
    const metadataBefore = screen.getByTestId("applied-metadata").textContent;
    const nextOrbit = deferred();
    const nextPotential = deferred();
    simulateOrbit.mockImplementationOnce(() => nextOrbit.promise);
    fetchVeff.mockImplementationOnce(() => nextPotential.promise);

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "2" } });
    fireEvent.click(generateButton());
    await waitFor(() => expect(simulateOrbit).toHaveBeenCalledTimes(2));

    await act(async () => {
      nextOrbit.resolve(orbitResult(20));
      await Promise.resolve();
    });
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialBefore);
    expect(screen.getByTestId("orbit-plot").dataset.plot).toBe(orbitBefore);
    expect(screen.getByTestId("applied-metadata").textContent).toBe(metadataBefore);
    expect(screen.getByTestId("pending-changes")).toBeTruthy();

    await act(async () => {
      nextPotential.reject(new Error("falha controlada no potencial"));
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText(/falha controlada no potencial/)).toBeTruthy());
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialBefore);
    expect(screen.getByTestId("orbit-plot").dataset.plot).toBe(orbitBefore);
    expect(screen.getByTestId("applied-metadata").textContent).toBe(metadataBefore);
    expect(screen.getByTestId("pending-changes")).toBeTruthy();
  });

  it("Restaurar padrão muda apenas os campos e so aplica os padroes apos Gerar", async () => {
    render(<App />);
    await waitForInitialSimulation();
    openClassicAdvanced();

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "2" } });
    fireEvent.click(generateButton());
    await waitFor(() => expect(readPlot("potential-plot").layout.shapes[0].x0).toBe(4));
    const callsAfterNonDefault = simulateOrbit.mock.calls.length;
    const potentialNonDefault = screen.getByTestId("potential-plot").dataset.plot;
    const orbitNonDefault = screen.getByTestId("orbit-plot").dataset.plot;
    const useEnergyCheckbox = screen.getByRole("checkbox", { name: /Usar Ebar/i });
    const autoRangeCheckbox = screen.getByRole("checkbox", {
      name: /Ajustar automaticamente o intervalo do potencial/i,
    });

    fireEvent.click(useEnergyCheckbox);
    fireEvent.click(autoRangeCheckbox);
    fireEvent.change(screen.getByLabelText(/Tipo de partícula/), { target: { value: "photon" } });
    fireEvent.change(numberInput(/Energia/), { target: { value: "2" } });
    fireEvent.change(numberInput(/Momento angular/), { target: { value: "8" } });
    fireEvent.change(numberInput(/Raio inicial/), { target: { value: "25" } });
    fireEvent.change(screen.getByLabelText(/Sentido inicial/), { target: { value: "out" } });
    fireEvent.change(numberInput(/Número máximo de voltas/i), { target: { value: "12" } });
    fireEvent.change(numberInput(/Pontos usados na trajetória/), { target: { value: "5000" } });
    fireEvent.change(numberInput(/^r_min/), { target: { value: "2.5" } });
    fireEvent.change(numberInput(/^r_max/), { target: { value: "80" } });
    fireEvent.change(numberInput(/Pontos usados no potencial/), { target: { value: "3000" } });
    expect(useEnergyCheckbox.checked).toBe(false);
    expect(autoRangeCheckbox.checked).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Restaurar padrão/i }));

    expect(numberInput(/Massa do buraco negro/).value).toBe("1");
    expect(screen.getByLabelText(/Tipo de partícula/).value).toBe("massive");
    expect(numberInput(/Energia/).value).toBe("1.05");
    expect(numberInput(/Momento angular/).value).toBe("4.2");
    expect(numberInput(/Raio inicial/).value).toBe("20");
    expect(screen.getByLabelText(/Sentido inicial/).value).toBe("in");
    expect(numberInput(/Número máximo de voltas/i).value).toBe("6");
    expect(numberInput(/Pontos usados na trajetória/).value).toBe("4000");
    expect(numberInput(/Pontos usados no potencial/).value).toBe("2000");
    expect(screen.getByRole("checkbox", { name: /Usar Ebar/i }).checked).toBe(true);
    expect(autoRangeCheckbox.checked).toBe(true);
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialNonDefault);
    expect(screen.getByTestId("orbit-plot").dataset.plot).toBe(orbitNonDefault);
    expect(simulateOrbit).toHaveBeenCalledTimes(callsAfterNonDefault);
    expect(fetchVeff).toHaveBeenCalledTimes(callsAfterNonDefault);

    fireEvent.click(generateButton());
    await waitFor(() => expect(readPlot("potential-plot").layout.shapes[0].x0).toBe(2));
    expect(orbitOutlines(readPlot("orbit-plot"))[0].x1).toBe(2);
    expect(readPlot("potential-plot").data.find((trace) => trace.name === "U_eff(r)").y).toEqual([1, 1.1, 1.2]);
    expect(readPlot("orbit-plot").data.find((trace) => trace.name === "trajetória").x).toEqual([0, 1]);
    expect(screen.getByTestId("potential-plot").dataset.plot).not.toBe(potentialNonDefault);
    expect(screen.getByTestId("orbit-plot").dataset.plot).not.toBe(orbitNonDefault);
    expect(simulateOrbit).toHaveBeenCalledTimes(callsAfterNonDefault + 1);
    expect(fetchVeff).toHaveBeenCalledTimes(callsAfterNonDefault + 1);
  });

  it("mostra alteracoes pendentes ate reverter ou aplicar o draft com sucesso", async () => {
    render(<App />);
    await waitForInitialSimulation();
    expect(screen.queryByTestId("pending-changes")).toBeNull();

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "2" } });
    expect(screen.getByTestId("pending-changes").textContent).toMatch(/alterações não aplicadas/i);

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "1" } });
    expect(screen.queryByTestId("pending-changes")).toBeNull();

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "2" } });
    fireEvent.click(generateButton());
    await waitFor(() => expect(screen.queryByTestId("pending-changes")).toBeNull());
    expect(readPlot("potential-plot").layout.shapes[0].x0).toBe(4);
  });

  it("falha de validacao nao envia requisicoes nem substitui a simulacao valida", async () => {
    render(<App />);
    await waitForInitialSimulation();
    const potentialBefore = screen.getByTestId("potential-plot").dataset.plot;
    const orbitBefore = screen.getByTestId("orbit-plot").dataset.plot;

    fireEvent.change(numberInput(/Massa do buraco negro/), { target: { value: "0" } });
    fireEvent.click(generateButton());

    await waitFor(() => expect(screen.getAllByText(/Massa central inválida/)).toHaveLength(2));
    expect(simulateOrbit).toHaveBeenCalledTimes(1);
    expect(fetchVeff).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("potential-plot").dataset.plot).toBe(potentialBefore);
    expect(screen.getByTestId("orbit-plot").dataset.plot).toBe(orbitBefore);
    expect(screen.getByTestId("pending-changes").textContent).toMatch(/alterações não aplicadas/i);
  });
});

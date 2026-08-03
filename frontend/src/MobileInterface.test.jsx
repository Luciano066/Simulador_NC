/* @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hookState = vi.hoisted(() => ({
  classic: {
    hasPendingChanges: false,
    orbitLoading: false,
    potentialLoading: false,
    orbitErr: "",
    potentialErr: "",
  },
  legacy: {
    hasPendingChanges: false,
    orbitLoading: false,
    potentialLoading: false,
    orbitErr: "",
    potentialErr: "",
  },
  runClassic: vi.fn(),
  runLegacy: vi.fn(),
  resizePlot: vi.fn(),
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
    setNum: () => () => {},
    setStr: () => () => {},
    useEnergyParam: true,
    setUseEnergyParam: () => {},
    draftUseEnergyParamForMassive: true,
    autoRange: true,
    setAutoRange: () => {},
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
      critPoints: [{ r: 6, v: 0.02 }],
      potentialStats: { vmax: 0.02 },
      orbit: {
        x: [20, 18],
        y: [0, 2],
        meta: { points_returned: 2, captured: false },
      },
      potential: {
        r: [2.2, 6, 10],
        U_eff: [-0.1, 0.02, -0.01],
        meta: { n: 3 },
      },
      generationId: 1,
    },
    hasPendingChanges: hookState.classic.hasPendingChanges,
    orbitLoading: hookState.classic.orbitLoading,
    potentialLoading: hookState.classic.potentialLoading,
    runSimulation: hookState.runClassic,
    resetDefaults: () => {},
    orbitErr: hookState.classic.orbitErr,
    potentialErr: hookState.classic.potentialErr,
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
        rst: 12,
        energy_level: 0.1,
        capture_radius: 2,
        points_returned: 2,
        captured: false,
        returned: true,
        termination_reason: "u_max",
      },
    },
    legacyVeff: {
      r: [0.05, 3, 12],
      V_eff: [-0.2, 0.1, 0.02],
      meta: {
        theta: 0.05,
        rst: 12,
        energy_level: 0.1,
        particle: "massive",
        critical_points: { maxima: [], minima: [] },
      },
    },
    setLegacyNum: () => () => {},
    setLegacyStr: () => () => {},
    setLegacyBool: () => () => {},
    applyLegacyPreset: () => {},
    runLegacySimulation: hookState.runLegacy,
    resetLegacyDefaults: () => {},
    legacyOrbitLoading: hookState.legacy.orbitLoading,
    legacyPotentialLoading: hookState.legacy.potentialLoading,
    legacyOrbitErr: hookState.legacy.orbitErr,
    legacyPotentialErr: hookState.legacy.potentialErr,
    legacyHasPendingChanges: hookState.legacy.hasPendingChanges,
  }),
}));

vi.mock("plotly.js/dist/plotly", () => ({
  default: { Plots: { resize: hookState.resizePlot } },
}));

vi.mock("react-plotly.js", () => ({
  default: ({ config, data, layout, style }) => (
    <div
      data-testid="plotly-plot"
      data-config={JSON.stringify(config)}
      data-layout={JSON.stringify(layout)}
      data-style={JSON.stringify(style)}
      data-traces={JSON.stringify((data ?? []).map(({ name }) => name))}
    />
  ),
}));

import App from "./App";
import {
  COMPACT_LANDSCAPE_QUERY,
  COMPACT_PLOT_QUERY,
  LANDSCAPE_QUERY,
  NARROW_VIEWPORT_QUERY,
  STACKED_PLOTS_QUERY,
} from "./hooks/useMediaQuery";
import { MOBILE_MODEBAR_BUTTONS } from "./utils/plot";

function createMatchMediaController() {
  const records = new Map();

  const matchMedia = vi.fn((query) => {
    if (records.has(query)) return records.get(query).mediaQueryList;

    const listeners = new Set();
    const mediaQueryList = {
      matches: false,
      media: query,
      onchange: null,
      addEventListener: (type, listener) => {
        if (type === "change") listeners.add(listener);
      },
      removeEventListener: (type, listener) => {
        if (type === "change") listeners.delete(listener);
      },
      addListener: (listener) => listeners.add(listener),
      removeListener: (listener) => listeners.delete(listener),
      dispatchEvent: (event) => {
        listeners.forEach((listener) => {
          if (typeof listener === "function") listener(event);
          else listener.handleEvent?.(event);
        });
        return true;
      },
    };

    records.set(query, { listeners, mediaQueryList });
    return mediaQueryList;
  });

  const set = (query, matches) => {
    const mediaQueryList = matchMedia(query);
    if (mediaQueryList.matches === matches) return;

    mediaQueryList.matches = matches;
    const event = new Event("change");
    Object.defineProperties(event, {
      matches: { value: matches },
      media: { value: query },
    });
    mediaQueryList.dispatchEvent(event);
  };

  const setMany = (values) => {
    Object.entries(values).forEach(([query, matches]) => set(query, matches));
  };

  return { matchMedia, records, set, setMany };
}

class ResizeObserverMock {
  constructor(callback) {
    this.callback = callback;
  }

  observe() {}

  unobserve() {}

  disconnect() {}
}

const originalMatchMedia = window.matchMedia;
let media;

function setDesktop() {
  media.setMany({
    [NARROW_VIEWPORT_QUERY]: false,
    [STACKED_PLOTS_QUERY]: false,
    [COMPACT_LANDSCAPE_QUERY]: false,
    [LANDSCAPE_QUERY]: false,
    [COMPACT_PLOT_QUERY]: false,
  });
}

function setMobilePortrait() {
  media.setMany({
    [NARROW_VIEWPORT_QUERY]: true,
    [STACKED_PLOTS_QUERY]: true,
    [COMPACT_LANDSCAPE_QUERY]: false,
    [LANDSCAPE_QUERY]: false,
    [COMPACT_PLOT_QUERY]: true,
  });
}

function plotOutputs(container) {
  return [...container.querySelectorAll('[data-testid="plotly-plot"]')];
}

function readData(element, name) {
  return JSON.parse(element.dataset[name]);
}

function expectControlsToHaveLabels(container) {
  const controls = [...container.querySelectorAll("input, select")];
  expect(controls.length).toBeGreaterThan(0);
  controls.forEach((control) => {
    expect((control.labels?.length ?? 0) > 0 || Boolean(control.getAttribute("aria-label"))).toBe(true);
  });
}

beforeEach(() => {
  Object.assign(hookState.classic, {
    hasPendingChanges: false,
    orbitLoading: false,
    potentialLoading: false,
    orbitErr: "",
    potentialErr: "",
  });
  Object.assign(hookState.legacy, {
    hasPendingChanges: false,
    orbitLoading: false,
    potentialLoading: false,
    orbitErr: "",
    potentialErr: "",
  });
  hookState.runClassic.mockClear();
  hookState.runLegacy.mockClear();
  hookState.resizePlot.mockClear();

  media = createMatchMediaController();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: media.matchMedia,
  });
  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  setDesktop();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
  document.body.className = "";
});

describe("interface responsiva mobile", () => {
  it("inicia recolhida em 390 px, mantém parâmetros antes dos dois plots empilhados e oferece um único CTA", () => {
    setMobilePortrait();
    const { container } = render(<App />);

    const page = container.querySelector(".page");
    const layout = container.querySelector("#classic-panel .simulation-layout");
    const parameterRow = layout.children[0];
    const plots = layout.children[1];
    const parameterContent = container.querySelector("#classic-parameters-content");

    expect(page.dataset.mobileLayout).toBe("true");
    expect(page.dataset.orientation).toBe("portrait");
    expect(parameterRow.classList.contains("parameter-row")).toBe(true);
    expect(plots.classList.contains("plots-grid")).toBe(true);
    expect(plots.classList.contains("is-stacked")).toBe(true);
    expect(plots.dataset.layout).toBe("stacked");
    expect(plots.children).toHaveLength(2);
    expect(parameterRow.compareDocumentPosition(plots) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(parameterContent.hidden).toBe(true);
    expect(screen.getByRole("button", { name: "Mostrar parâmetros" }).getAttribute("aria-expanded")).toBe("false");

    const card = container.querySelector(".parameter-card");
    const generate = within(card).getByRole("button", { name: "Gerar simulacao" });
    expect(card.querySelectorAll(".primary-action")).toHaveLength(1);
    fireEvent.click(generate);
    expect(hookState.runClassic).toHaveBeenCalledTimes(1);
  });

  it("mantém opções avançadas fechadas, um único CTA e marca apenas sliders ocultáveis no mobile", () => {
    setMobilePortrait();
    const { container } = render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Mostrar parâmetros" }));
    const classicCard = container.querySelector("#classic-panel .parameter-card");
    const classicAdvanced = classicCard.querySelector("#classic-advanced-parameters");
    expect(classicAdvanced.hidden).toBe(true);
    expect(within(classicCard).getByRole("button", { name: "Mostrar opções avançadas" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
    fireEvent.click(within(classicCard).getByRole("button", { name: "Mostrar opções avançadas" }));
    expect(classicAdvanced.hidden).toBe(false);
    expect(classicCard.querySelectorAll(".primary-action")).toHaveLength(1);

    const massField = within(classicCard)
      .getByLabelText(/Massa do buraco negro/, { selector: 'input[type="number"]' })
      .closest("label");
    const angularField = within(classicCard)
      .getByLabelText(/Momento angular/, { selector: 'input[type="number"]' })
      .closest("label");
    const turnsField = within(classicCard)
      .getByLabelText(/Número máximo de voltas/i, { selector: 'input[type="number"]' })
      .closest("label");
    expect(massField.querySelector('input[type="range"]')?.classList.contains("mobile-slider")).toBe(true);
    expect(angularField.querySelector('input[type="range"]')?.classList.contains("mobile-slider")).toBe(true);
    expect(turnsField.querySelector('input[type="range"]')).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Modelo não comutativo" }));
    fireEvent.click(screen.getByRole("button", { name: "Mostrar parâmetros" }));
    const legacyCard = container.querySelector("#legacy-panel .parameter-card");
    const thetaField = within(legacyCard)
      .getByLabelText(/Parâmetro de não comutatividade/, { selector: 'input[type="number"]' })
      .closest("label");
    const thetaSlider = thetaField.querySelector('input[type="range"]');
    expect(legacyCard.querySelector("#legacy-advanced-parameters").hidden).toBe(true);
    expect(thetaSlider).toBeTruthy();
    expect(thetaSlider.classList.contains("mobile-slider")).toBe(false);
    expect(legacyCard.querySelectorAll(".primary-action")).toHaveLength(1);
  });

  it("inicia expandida no desktop e preserva exatamente a configuração e as legendas desktop", () => {
    const { container } = render(<App />);

    expect(container.querySelector(".page").dataset.mobileLayout).toBe("false");
    expect(container.querySelector("#classic-parameters-content").hidden).toBe(false);
    expect(screen.getByRole("button", { name: "Ocultar parâmetros" }).getAttribute("aria-expanded")).toBe("true");

    const plots = plotOutputs(container);
    expect(plots).toHaveLength(2);
    plots.forEach((plot) => {
      expect(plot.closest("[data-plot-layout]").dataset.plotLayout).toBe("desktop");
      expect(readData(plot, "config")).toEqual({ responsive: true, displaylogo: false });

      const layout = readData(plot, "layout");
      expect(layout.height).toBe(440);
      expect(layout.margin).toEqual({ l: 48, r: 14, t: 46, b: 42 });
      expect(layout.legend).toMatchObject({
        xref: "paper",
        yref: "paper",
        y: 0.98,
        yanchor: "top",
        bgcolor: "rgba(0,0,0,0)",
        borderwidth: 0,
        font: { size: 11, color: "#e5e7eb" },
        maxheight: 0.38,
      });
    });
    expect(readData(plots[0], "layout").legend.x).toBe(0.98);
    expect(readData(plots[1], "layout").legend.x).toBe(0.02);
  });

  it("reage separadamente a NARROW, STACKED e COMPACT_PLOT e volta ao layout desktop", () => {
    const { container } = render(<App />);
    const page = container.querySelector(".page");

    act(() => media.set(NARROW_VIEWPORT_QUERY, true));
    expect(page.dataset.mobileLayout).toBe("true");
    expect(container.querySelector("#classic-parameters-content").hidden).toBe(true);
    expect(container.querySelector(".plots-grid").dataset.layout).toBe("grid");

    act(() => media.set(STACKED_PLOTS_QUERY, true));
    expect(container.querySelector(".plots-grid").classList.contains("is-stacked")).toBe(true);
    expect(container.querySelector(".plots-grid").dataset.layout).toBe("stacked");

    act(() => media.set(COMPACT_PLOT_QUERY, true));
    plotOutputs(container).forEach((plot) => {
      expect(plot.closest("[data-plot-layout]").dataset.plotLayout).toBe("compact");
      expect(readData(plot, "config").modeBarButtons).toEqual(MOBILE_MODEBAR_BUTTONS);
      expect(readData(plot, "layout").height).toBeUndefined();
    });

    act(() => {
      media.setMany({
        [NARROW_VIEWPORT_QUERY]: false,
        [STACKED_PLOTS_QUERY]: false,
        [COMPACT_PLOT_QUERY]: false,
      });
    });
    expect(page.dataset.mobileLayout).toBe("false");
    expect(container.querySelector("#classic-parameters-content").hidden).toBe(false);
    expect(container.querySelector(".plots-grid").dataset.layout).toBe("grid");
    plotOutputs(container).forEach((plot) => {
      expect(plot.closest("[data-plot-layout]").dataset.plotLayout).toBe("desktop");
      expect(readData(plot, "config")).toEqual({ responsive: true, displaylogo: false });
    });
  });

  it("acompanha a rotação de 430 x 932 para 932 x 430 pela media query de paisagem compacta", () => {
    expect(COMPACT_LANDSCAPE_QUERY).toBe(
      "(max-width: 1024px) and (max-height: 500px) and (orientation: landscape)",
    );
    setMobilePortrait();
    const { container } = render(<App />);
    const page = container.querySelector(".page");

    expect(page.dataset.orientation).toBe("portrait");
    expect(container.querySelector("#classic-parameters-content").hidden).toBe(true);

    act(() => {
      media.setMany({
        [NARROW_VIEWPORT_QUERY]: false,
        [STACKED_PLOTS_QUERY]: false,
        [COMPACT_LANDSCAPE_QUERY]: true,
        [COMPACT_PLOT_QUERY]: true,
        [LANDSCAPE_QUERY]: true,
      });
    });

    expect(page.dataset.orientation).toBe("landscape");
    expect(page.dataset.mobileLayout).toBe("true");
    expect(container.querySelector("#classic-parameters-content").hidden).toBe(true);
    expect(container.querySelector(".plots-grid").dataset.layout).toBe("stacked");
    expect(screen.getByRole("button", { name: "Mostrar parâmetros" })).toBeTruthy();

    act(() => {
      media.setMany({
        [NARROW_VIEWPORT_QUERY]: true,
        [STACKED_PLOTS_QUERY]: true,
        [COMPACT_LANDSCAPE_QUERY]: false,
        [LANDSCAPE_QUERY]: false,
      });
    });
    expect(page.dataset.orientation).toBe("portrait");
    expect(page.dataset.mobileLayout).toBe("true");
  });

  it("preserva uma expansão manual durante a rotação e mantém estado independente por modo", () => {
    setMobilePortrait();
    const { container } = render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Mostrar parâmetros" }));
    expect(container.querySelector("#classic-parameters-content").hidden).toBe(false);

    act(() => {
      media.setMany({
        [NARROW_VIEWPORT_QUERY]: false,
        [COMPACT_LANDSCAPE_QUERY]: true,
        [LANDSCAPE_QUERY]: true,
      });
    });
    expect(container.querySelector("#classic-parameters-content").hidden).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Modelo não comutativo" }));
    expect(container.querySelector("#legacy-parameters-content").hidden).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar parâmetros" }));
    expect(container.querySelector("#legacy-parameters-content").hidden).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Schwarzschild clássico" }));
    expect(container.querySelector("#classic-parameters-content").hidden).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Ocultar parâmetros" }));
    expect(container.querySelector("#classic-parameters-content").hidden).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Modelo não comutativo" }));
    expect(container.querySelector("#legacy-parameters-content").hidden).toBe(false);
  });

  it("mantém os rótulos completos das abas e associa nomes acessíveis aos controles dos dois modos", () => {
    const { container } = render(<App />);
    const classicTab = screen.getByRole("button", { name: "Schwarzschild clássico" });
    const legacyTab = screen.getByRole("button", { name: "Modelo não comutativo" });

    expect(classicTab.textContent).toBe("Schwarzschild clássico");
    expect(legacyTab.textContent).toBe("Modelo não comutativo");
    expect(classicTab.tagName).toBe("BUTTON");
    expect(legacyTab.tagName).toBe("BUTTON");
    expect(classicTab.getAttribute("aria-pressed")).toBe("true");

    const classicCard = container.querySelector("#classic-panel .parameter-card");
    expectControlsToHaveLabels(classicCard);
    expect(within(classicCard).getByLabelText(/Massa do buraco negro/, { selector: 'input[type="number"]' })).toBeTruthy();
    expect(within(classicCard).getByLabelText("Massa do buraco negro (controle deslizante)")).toBeTruthy();
    fireEvent.click(within(classicCard).getByRole("button", { name: "Mostrar opções avançadas" }));
    expect(within(classicCard).getByRole("checkbox", { name: "Usar Ebar" })).toBeTruthy();

    fireEvent.click(legacyTab);
    expect(legacyTab.getAttribute("aria-pressed")).toBe("true");
    const legacyCard = container.querySelector("#legacy-panel .parameter-card");
    expectControlsToHaveLabels(legacyCard);

    const fullWell = screen.getByRole("checkbox", { name: "Mostrar poço completo" });
    const fullWellLabel = container.querySelector('label[for="legacy-show-full-well"]');
    expect(fullWell.id).toBe("legacy-show-full-well");
    expect(fullWell.labels).toHaveLength(1);
    expect(fullWellLabel?.textContent).toContain("Mostrar poço completo");
    fireEvent.click(fullWellLabel);
    expect(fullWell.checked).toBe(true);
  });

  it("abre e fecha a explicação por um botão semântico", () => {
    const { container } = render(<App />);
    const toggle = screen.getByRole("button", { name: /Entenda o simulador/ });
    const content = container.querySelector("#simulator-explanation-content");

    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.getAttribute("aria-controls")).toBe("simulator-explanation-content");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(content.hidden).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(content.hidden).toBe(false);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(content.hidden).toBe(true);
  });

  it("mantém no mobile a estrutura semântica usada pela tipografia da explicação", () => {
    setMobilePortrait();
    const { container } = render(<App />);
    const explanation = container.querySelector(".simulator-explanation");
    const toggle = within(explanation).getByRole("button", { name: /Entenda o simulador/ });

    expect(container.querySelector(".page").dataset.mobileLayout).toBe("true");
    expect(toggle.querySelector(".eyebrow")).toBeTruthy();
    expect(toggle.querySelector(".explanation-title")).toBeTruthy();

    fireEvent.click(toggle);
    const content = explanation.querySelector(".explanation-content");
    expect(content.hidden).toBe(false);
    expect(content.querySelector(".explanation-intro")).toBeTruthy();
    expect(content.querySelector(".explanation-grid")).toBeTruthy();
    expect(content.querySelectorAll(".explanation-grid > section")).toHaveLength(4);
    expect(content.querySelector(".parameter-definitions")).toBeTruthy();
  });

  it("mantém erros completos e um resumo visíveis quando o painel está recolhido", () => {
    hookState.classic.orbitErr = "Falha na órbita: https://api.example.test/uma/url/muito-longa/sem-quebras";
    hookState.classic.potentialErr = "Falha controlada no potencial";
    setMobilePortrait();
    const { container } = render(<App />);

    expect(container.querySelector("#classic-parameters-content").hidden).toBe(true);
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(2);
    expect(alerts[0].textContent).toContain("https://api.example.test/uma/url/muito-longa/sem-quebras");
    expect(alerts[1].textContent).toContain("Falha controlada no potencial");

    const summary = container.querySelector(".panel-compact-feedback .is-error");
    expect(summary.textContent).toMatch(/Erro em órbita e potencial/i);
    expect(screen.queryAllByRole("status")).toHaveLength(0);
    expect(container.querySelector(".panel-errors").closest(".parameter-content")).toBeNull();
    expect(container.querySelectorAll(".parameter-card .primary-action")).toHaveLength(1);
  });

  it("expõe loading e alterações pendentes na barra recolhida sem duplicar a ação principal", () => {
    hookState.classic.orbitLoading = true;
    hookState.classic.hasPendingChanges = true;
    setMobilePortrait();
    const { container } = render(<App />);
    const card = container.querySelector(".parameter-card");

    expect(card.getAttribute("aria-busy")).toBe("true");
    expect(card.querySelectorAll(".primary-action")).toHaveLength(1);
    expect(within(card).getByRole("button", { name: "Calculando..." }).disabled).toBe(true);
    const feedback = within(card).getByRole("status");
    expect(feedback.textContent).toMatch(/Calculando simulação/i);
    expect(feedback.textContent).toMatch(/Alterações não aplicadas/i);
  });

  it("aplica a whitelist mobile da modebar e mantém legendas compactas dentro dos gráficos", () => {
    setMobilePortrait();
    const { container } = render(<App />);
    const plots = plotOutputs(container);

    expect(plots).toHaveLength(2);
    plots.forEach((plot) => {
      expect(readData(plot, "config")).toEqual({
        responsive: true,
        displaylogo: false,
        displayModeBar: true,
        modeBarButtons: MOBILE_MODEBAR_BUTTONS,
      });

      const layout = readData(plot, "layout");
      expect(layout.title).toBeUndefined();
      expect(layout.height).toBeUndefined();
      expect(layout.autosize).toBe(true);
      expect(layout.margin).toEqual({ l: 42, r: 8, t: 48, b: 40 });
      expect(layout.legend).toMatchObject({
        xref: "paper",
        yref: "paper",
        y: 0.02,
        yanchor: "bottom",
        bgcolor: "rgba(0,0,0,0)",
        borderwidth: 0,
        font: { size: 10, color: "#e5e7eb" },
        itemwidth: 30,
        maxheight: 0.32,
      });
      expect(layout.legend.x).toBeGreaterThanOrEqual(0);
      expect(layout.legend.x).toBeLessThanOrEqual(1);
      expect(readData(plot, "style")).toMatchObject({ width: "100%", maxWidth: "100%", height: "100%" });
    });

    expect(readData(plots[0], "layout").legend.x).toBe(0.98);
    expect(readData(plots[1], "layout").legend.x).toBe(0.02);
    expect(readData(plots[0], "traces")).toEqual(["U_eff(r)", "Ebar", "extremos"]);
    expect(readData(plots[1], "traces")).toEqual(["trajetoria", "inicio", "fim", "BH"]);
  });

  it("mantém CTA, estados, erros, poço completo e plots mobile no modo não comutativo recolhido", () => {
    hookState.legacy.hasPendingChanges = true;
    hookState.legacy.orbitErr = "Falha controlada na órbita NC";
    hookState.legacy.potentialErr = "Falha controlada no potencial NC";
    setMobilePortrait();
    const { container, rerender } = render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Modelo não comutativo" }));
    const panel = container.querySelector("#legacy-panel");
    const card = panel.querySelector(".parameter-card");

    expect(panel.querySelector("#legacy-parameters-content").hidden).toBe(true);
    expect(card.querySelectorAll(".primary-action")).toHaveLength(1);
    fireEvent.click(within(card).getByRole("button", { name: "Gerar simulacao" }));
    expect(hookState.runLegacy).toHaveBeenCalledTimes(1);
    expect(within(card).getAllByRole("alert")).toHaveLength(2);
    expect(within(card).getByRole("status").textContent).toMatch(/Alterações não aplicadas/i);
    expect(card.querySelector(".status-chip.is-error").textContent).toMatch(
      /Erro em órbita não comutativa e potencial não comutativo/i,
    );

    hookState.legacy.orbitLoading = true;
    rerender(<App />);
    expect(card.getAttribute("aria-busy")).toBe("true");
    expect(within(card).getByRole("button", { name: "Calculando..." }).disabled).toBe(true);
    expect(within(card).getByRole("status").textContent).toMatch(/Calculando simulação/i);

    const fullWell = within(panel).getByRole("checkbox", { name: "Mostrar poço completo" });
    expect(fullWell.id).toBe("legacy-show-full-well");
    expect(panel.querySelector('label[for="legacy-show-full-well"]')).toBeTruthy();

    const plots = plotOutputs(panel);
    expect(plots).toHaveLength(2);
    plots.forEach((plot) => {
      expect(readData(plot, "config").modeBarButtons).toEqual(MOBILE_MODEBAR_BUTTONS);
      expect(readData(plot, "layout").legend).toMatchObject({
        xref: "paper",
        yref: "paper",
        y: 0.02,
        yanchor: "bottom",
        bgcolor: "rgba(0,0,0,0)",
        borderwidth: 0,
        font: { size: 10, color: "#e5e7eb" },
      });
    });
  });
});

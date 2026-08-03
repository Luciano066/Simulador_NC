/* @vitest-environment jsdom */

import { cleanup, createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiMocks = vi.hoisted(() => ({
  classicOrbit: vi.fn(),
  classicPotential: vi.fn(),
  legacyOrbit: vi.fn(),
  legacyPotential: vi.fn(),
}));

vi.mock("./api/simulate", () => ({ simulateOrbit: apiMocks.classicOrbit }));
vi.mock("./api/veff", () => ({ fetchVeff: apiMocks.classicPotential }));
vi.mock("./api/simulate_nc_legacy", () => ({ simulateOrbitNCLegacy: apiMocks.legacyOrbit }));
vi.mock("./api/veff_nc_legacy", () => ({ fetchVeffNCLegacy: apiMocks.legacyPotential }));

import { LegacyNcParameterPanel } from "./components/LegacyNcParameterPanel";
import { NumericInput } from "./components/NumericInput";
import { ParameterPanel } from "./components/ParameterPanel";
import { useLegacyNcSimulation } from "./hooks/useLegacyNcSimulation";
import { useSchwarzschildSimulation } from "./hooks/useSchwarzschildSimulation";

function ClassicHarness() {
  const simulation = useSchwarzschildSimulation();

  return (
    <>
      <ParameterPanel
        draftParams={simulation.draftParams}
        setNum={simulation.setNum}
        setStr={simulation.setStr}
        useEnergyParam={simulation.useEnergyParam}
        setUseEnergyParam={simulation.setUseEnergyParam}
        draftUseEnergyParamForMassive={simulation.draftUseEnergyParamForMassive}
        autoRange={simulation.autoRange}
        setAutoRange={simulation.setAutoRange}
        draftRMinUsed={simulation.draftRMinUsed}
        draftRMaxUsed={simulation.draftRMaxUsed}
        appliedSimulation={simulation.appliedSimulation}
        hasPendingChanges={simulation.hasPendingChanges}
        orbitLoading={simulation.orbitLoading}
        potentialLoading={simulation.potentialLoading}
        runSimulation={simulation.runSimulation}
        resetDefaults={simulation.resetDefaults}
        orbitErr={simulation.orbitErr}
        potentialErr={simulation.potentialErr}
      />
      <output data-testid="classic-draft-type">{typeof simulation.draftParams.M}</output>
    </>
  );
}

function LegacyHarness() {
  const simulation = useLegacyNcSimulation();

  return (
    <>
      <LegacyNcParameterPanel
        legacyParams={simulation.legacyParams}
        legacyTraj={simulation.legacyTraj}
        legacyVeff={simulation.legacyVeff}
        setLegacyNum={simulation.setLegacyNum}
        setLegacyStr={simulation.setLegacyStr}
        setLegacyBool={simulation.setLegacyBool}
        applyLegacyPreset={simulation.applyLegacyPreset}
        runLegacySimulation={simulation.runLegacySimulation}
        resetLegacyDefaults={simulation.resetLegacyDefaults}
        legacyOrbitLoading={simulation.legacyOrbitLoading}
        legacyPotentialLoading={simulation.legacyPotentialLoading}
        legacyOrbitErr={simulation.legacyOrbitErr}
        legacyPotentialErr={simulation.legacyPotentialErr}
        hasPendingChanges={simulation.legacyHasPendingChanges}
      />
      <output data-testid="legacy-draft-type">{typeof simulation.legacyParams.theta}</output>
    </>
  );
}

beforeEach(() => {
  apiMocks.classicOrbit.mockReset().mockResolvedValue({ x: [20, 19], y: [0, 1] });
  apiMocks.classicPotential.mockReset().mockResolvedValue({ r: [2.2, 20], U_eff: [-0.1, 0.02] });
  apiMocks.legacyOrbit.mockReset().mockResolvedValue({
    phi: [0, 0.1],
    r: [12, 11],
    V_eff: [-0.2, 0.1],
    x: [12, 11],
    y: [0, 1],
    meta: {
      metric: "nc-legacy",
      particle: "massive",
      theta: 0.05,
      L: 1,
      E: 0.1,
      b: 5,
      rst: 12,
      energy_level: 0.1,
      r_max_orbit: 12,
    },
  });
  apiMocks.legacyPotential.mockReset().mockResolvedValue({
    r: [0.05, 12],
    V_eff: [-0.2, 0.1],
    meta: {
      metric: "nc-legacy",
      particle: "massive",
      theta: 0.05,
      L: 1,
      E: 0.1,
      b: 5,
      rst: 12,
      energy_level: 0.1,
    },
  });
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("inputs numericos", () => {
  it("cancela wheel, desfoca o campo e preserva o valor", () => {
    const onChange = vi.fn();
    render(<NumericInput aria-label="Campo numerico" value={3} onChange={onChange} />);
    const input = screen.getByRole("spinbutton", { name: "Campo numerico" });
    const blur = vi.spyOn(input, "blur");
    const wheel = createEvent.wheel(input, { cancelable: true, deltaY: 100 });

    input.focus();
    fireEvent(input, wheel);

    expect(wheel.defaultPrevented).toBe(true);
    expect(blur).toHaveBeenCalledOnce();
    expect(document.activeElement).not.toBe(input);
    expect(input.value).toBe("3");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("mantem vazio temporario e volta a numero no painel classico e no slider", async () => {
    render(<ClassicHarness />);
    await screen.findByTestId("applied-metadata");
    const input = screen.getByRole("spinbutton", { name: /Massa do buraco negro/ });

    fireEvent.change(input, { target: { value: "" } });
    expect(input.value).toBe("");
    expect(screen.getByTestId("classic-draft-type").textContent).toBe("string");

    fireEvent.change(input, { target: { value: "2.5" } });
    expect(input.value).toBe("2.5");
    expect(screen.getByTestId("classic-draft-type").textContent).toBe("number");

    fireEvent.click(screen.getByRole("button", { name: "Gerar simulacao" }));
    await waitFor(() => expect(apiMocks.classicOrbit).toHaveBeenCalledTimes(2));
    expect(apiMocks.classicOrbit.mock.calls[1][0].M).toBe(2.5);
    expect(typeof apiMocks.classicOrbit.mock.calls[1][0].M).toBe("number");

    fireEvent.change(screen.getByRole("slider", { name: /Massa do buraco negro/ }), {
      target: { value: "3.1" },
    });
    expect(input.value).toBe("3.1");
    expect(screen.getByTestId("classic-draft-type").textContent).toBe("number");
  });

  it("mantem vazio temporario e volta a numero no painel nao comutativo", async () => {
    render(<LegacyHarness />);
    await screen.findByTestId("legacy-applied-metadata");
    const input = screen.getByRole("spinbutton", { name: /comutatividade/ });

    fireEvent.change(input, { target: { value: "" } });
    expect(input.value).toBe("");
    expect(screen.getByTestId("legacy-draft-type").textContent).toBe("string");

    fireEvent.change(input, { target: { value: "0.075" } });
    expect(input.value).toBe("0.075");
    expect(screen.getByTestId("legacy-draft-type").textContent).toBe("number");

    fireEvent.click(screen.getByRole("button", { name: "Gerar simulacao" }));
    await waitFor(() => expect(apiMocks.legacyOrbit).toHaveBeenCalledTimes(2));
    expect(apiMocks.legacyOrbit.mock.calls[1][0].theta).toBe(0.075);
    expect(typeof apiMocks.legacyOrbit.mock.calls[1][0].theta).toBe("number");
  });
});

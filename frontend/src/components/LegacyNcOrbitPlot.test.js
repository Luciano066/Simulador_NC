import { describe, expect, it } from "vitest";

import { buildDensityGrid, buildMassGlowShapes, getMassConcentrationRadius } from "../utils/ncDensity";

describe("buildDensityGrid", () => {
  it("espalha a densidade quando theta aumenta", () => {
    const narrow = buildDensityGrid([-1, 1], [-1, 1], 0.001, 1, 101);
    const wide = buildDensityGrid([-1, 1], [-1, 1], 0.1, 1, 101);

    const center = 50;
    const offCenter = 75;

    expect(narrow.z[center][center]).toBeCloseTo(1);
    expect(wide.z[center][center]).toBeCloseTo(1);
    expect(wide.z[center][offCenter]).toBeGreaterThan(narrow.z[center][offCenter]);
  });
});

describe("buildMassGlowShapes", () => {
  it("cria oito camadas circulares suaves, sem borda e centradas na origem", () => {
    const glow = buildMassGlowShapes(0.05);

    expect(glow).toHaveLength(8);
    glow.forEach((shape) => {
      expect(shape).toMatchObject({
        type: "circle",
        xref: "x",
        yref: "y",
        line: { width: 0 },
        layer: "below",
      });
      expect(shape.x0).toBe(-shape.x1);
      expect(shape.y0).toBe(-shape.y1);
      expect(shape.x0).toBe(shape.y0);
      expect(shape.x1).toBe(shape.y1);
      expect(shape.fillcolor).toMatch(/^rgba\(56, 189, 248, 0\.\d+\)$/);
    });

    const radii = glow.map((shape) => shape.x1);
    const alphas = glow.map((shape) => Number(shape.fillcolor.match(/([\d.]+)\)$/)[1]));
    expect(radii).toEqual([...radii].sort((left, right) => right - left));
    expect(alphas).toEqual([...alphas].sort((left, right) => left - right));
  });

  it("aumenta o raio externo com theta e não cria glow para theta inválido", () => {
    const narrow = buildMassGlowShapes(0.001);
    const wide = buildMassGlowShapes(0.1);

    expect(narrow[0].x1).toBeCloseTo(getMassConcentrationRadius(0.001));
    expect(wide[0].x1).toBeCloseTo(getMassConcentrationRadius(0.1));
    expect(wide[0].x1).toBeGreaterThan(narrow[0].x1);
    expect(buildMassGlowShapes(0)).toEqual([]);
    expect(buildMassGlowShapes(null)).toEqual([]);
  });
});

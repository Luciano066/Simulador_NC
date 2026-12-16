import { describe, expect, it } from "vitest";

import {
  MOBILE_MODEBAR_BUTTONS,
  ULTRA_NARROW_MODEBAR_BUTTONS,
  compactInternalLegend,
  downsampleXY,
  getPlotlyConfig,
  getResponsivePlotLayout,
} from "./plot";

describe("downsampleXY", () => {
  it("devolve os arrays originais quando ja cabem no limite", () => {
    const x = [0, 1, 2];
    const y = [3, 4, 5];
    const result = downsampleXY(x, y, 3);

    expect(result.x).toBe(x);
    expect(result.y).toBe(y);
  });

  it("respeita o limite e preserva o primeiro e o ultimo ponto", () => {
    for (const n of [5001, 7919, 50000]) {
      const x = Array.from({ length: n }, (_, index) => index);
      const y = x.map((value) => value * 2);
      const result = downsampleXY(x, y, 5000);

      expect(result.x.length).toBeLessThanOrEqual(5000);
      expect(result.x.length).toBe(result.y.length);
      expect(result.x[0]).toBe(0);
      expect(result.x.at(-1)).toBe(n - 1);
      expect(result.y.at(-1)).toBe(2 * (n - 1));
    }
  });
});

describe("getPlotlyConfig", () => {
  it("preserva exatamente as opcoes de desktop e fixa a configuracao responsiva", () => {
    const overrides = {
      displayModeBar: "hover",
      scrollZoom: true,
      responsive: false,
      displaylogo: true,
      modeBarButtonsToRemove: ["lasso2d"],
    };
    const original = structuredClone(overrides);

    expect(getPlotlyConfig(false, overrides)).toEqual({
      ...overrides,
      responsive: true,
      displaylogo: false,
    });
    expect(overrides).toEqual(original);
  });

  it("aplica no mobile somente a whitelist compacta da modebar", () => {
    const config = getPlotlyConfig(true, { scrollZoom: false });

    expect(config).toEqual({
      scrollZoom: false,
      responsive: true,
      displaylogo: false,
      displayModeBar: true,
      modeBarButtons: [
        ["zoom2d", "pan2d"],
        ["autoScale2d", "resetScale2d"],
      ],
    });
    expect(config.modeBarButtons.flat()).toEqual([
      "zoom2d",
      "pan2d",
      "autoScale2d",
      "resetScale2d",
    ]);
    expect(config.modeBarButtons).not.toBe(MOBILE_MODEBAR_BUTTONS);
    config.modeBarButtons.forEach((group, index) => {
      expect(group).not.toBe(MOBILE_MODEBAR_BUTTONS[index]);
    });
  });

  it("reduz novamente a modebar quando o zoom deixa menos de 260 CSS px", () => {
    const config = getPlotlyConfig(true, {}, true);

    expect(config.modeBarButtons).toEqual([
      ["zoom2d", "pan2d"],
      ["resetScale2d"],
    ]);
    expect(config.modeBarButtons).not.toBe(ULTRA_NARROW_MODEBAR_BUTTONS);
    expect(config.modeBarButtons.flat()).toHaveLength(3);
  });
});

describe("getResponsivePlotLayout", () => {
  it("preserva o layout desktop sem clonar ou alterar propriedades", () => {
    const layout = {
      autosize: false,
      height: 480,
      title: { text: "Potencial efetivo" },
      margin: { l: 72, r: 24, t: 64, b: 56 },
      legend: { x: 0.98, y: 0.98 },
    };

    expect(getResponsivePlotLayout(layout, false)).toBe(layout);
  });

  it("cria um layout mobile fluido sem mutar o original", () => {
    const layout = {
      autosize: false,
      height: 480,
      title: { text: "Trajetoria orbital" },
      margin: { l: 72, r: 24, t: 64, b: 56, pad: 6 },
      legend: {
        orientation: "v",
        xref: "paper",
        yref: "paper",
        x: 0.98,
        y: 0.98,
        xanchor: "right",
        yanchor: "top",
        bgcolor: "rgba(0,0,0,0)",
        borderwidth: 0,
        font: { size: 11, color: "#e5e7eb" },
        maxheight: 0.38,
      },
    };
    const original = structuredClone(layout);

    const responsive = getResponsivePlotLayout(layout, true);

    expect(responsive).not.toBe(layout);
    expect(layout).toEqual(original);
    expect(responsive.autosize).toBe(true);
    expect(responsive).not.toHaveProperty("height");
    expect(responsive).not.toHaveProperty("title");
    expect(responsive.margin).toEqual({ l: 42, r: 8, t: 48, b: 40, pad: 6 });
    expect(responsive.legend).toMatchObject({
      orientation: "v",
      xref: "paper",
      yref: "paper",
      x: 0.98,
      y: 0.02,
      xanchor: "right",
      yanchor: "bottom",
      bgcolor: "rgba(0,0,0,0)",
      borderwidth: 0,
      font: { size: 10, color: "#e5e7eb" },
      itemwidth: 30,
      maxheight: 0.5,
    });
    expect(responsive.legend).not.toBe(layout.legend);
    expect(responsive.legend.font).not.toBe(layout.legend.font);
  });
});

describe("compactInternalLegend", () => {
  it("mantem a legenda interna transparente e sem borda", () => {
    const legend = compactInternalLegend({ text: "#f8fafc" }, "left");

    expect(legend).toMatchObject({
      orientation: "v",
      x: 0.02,
      xanchor: "left",
      bgcolor: "rgba(0,0,0,0)",
      borderwidth: 0,
      font: { size: 11, color: "#f8fafc" },
    });
  });
});

export function downsampleXY(x, y, maxPoints = 7000) {
  const n = Math.min(x.length, y.length);
  if (n <= maxPoints) return { x, y };

  // Passo uniforme que sempre preserva o último ponto, para a curva chegar ao
  // fim do intervalo e o marcador de fim da órbita ficar no ponto real.
  const step = Math.ceil((n - 1) / Math.max(1, maxPoints - 1));
  const xd = [];
  const yd = [];
  for (let i = 0; i < n - 1; i += step) {
    xd.push(x[i]);
    yd.push(y[i]);
  }
  xd.push(x[n - 1]);
  yd.push(y[n - 1]);

  return { x: xd, y: yd };
}

export function computeRange(x, y, padFrac = 0.08) {
  if (!x.length || !y.length) return null;

  let xmin = Infinity;
  let xmax = -Infinity;
  let ymin = Infinity;
  let ymax = -Infinity;

  for (let i = 0; i < x.length; i += 1) {
    const xi = x[i];
    const yi = y[i];
    if (!Number.isFinite(xi) || !Number.isFinite(yi)) continue;
    if (xi < xmin) xmin = xi;
    if (xi > xmax) xmax = xi;
    if (yi < ymin) ymin = yi;
    if (yi > ymax) ymax = yi;
  }

  if (!Number.isFinite(xmin)) return null;

  const cx = (xmin + xmax) / 2;
  const cy = (ymin + ymax) / 2;
  const half = Math.max(xmax - xmin, ymax - ymin) / 2 || 1;
  const r = half * (1 + padFrac);

  return { xRange: [cx - r, cx + r], yRange: [cy - r, cy + r] };
}

export const MOBILE_MODEBAR_BUTTONS = Object.freeze([
  Object.freeze(["zoom2d", "pan2d"]),
  Object.freeze(["autoScale2d", "resetScale2d"]),
]);

export const ULTRA_NARROW_MODEBAR_BUTTONS = Object.freeze([
  Object.freeze(["zoom2d", "pan2d"]),
  Object.freeze(["resetScale2d"]),
]);

export function getPlotlyConfig(isCompact, overrides = {}, isUltraNarrow = false) {
  const baseConfig = {
    ...overrides,
    responsive: true,
    displaylogo: false,
  };

  if (!isCompact) return baseConfig;

  return {
    ...baseConfig,
    displayModeBar: true,
    modeBarButtons: (isUltraNarrow
      ? ULTRA_NARROW_MODEBAR_BUTTONS
      : MOBILE_MODEBAR_BUTTONS
    ).map((group) => [...group]),
  };
}

export function getResponsivePlotLayout(layout, isCompact) {
  if (!isCompact) return layout;

  const responsiveLayout = {
    ...layout,
    autosize: true,
    margin: {
      ...(layout?.margin ?? {}),
      l: 42,
      r: 8,
      t: 48,
      b: 40,
    },
    ...(layout?.legend
      ? {
          legend: {
            ...layout.legend,
            y: 0.02,
            yanchor: "bottom",
            font: {
              ...(layout.legend.font ?? {}),
              size: 10,
            },
            itemwidth: 30,
            // Com 0.32, legendas de 4 itens ganhavam barra de rolagem no celular
            // e, com o aparelho deitado, escondiam o último item.
            maxheight: 0.5,
          },
        }
      : {}),
  };

  delete responsiveLayout.height;
  delete responsiveLayout.title;

  return responsiveLayout;
}

export function compactInternalLegend(plotTheme, side = "right") {
  const isLeft = side === "left";

  return {
    orientation: "v",
    xref: "paper",
    yref: "paper",
    x: isLeft ? 0.02 : 0.98,
    y: 0.98,
    xanchor: isLeft ? "left" : "right",
    yanchor: "top",
    bgcolor: "rgba(0,0,0,0)",
    bordercolor: "rgba(148, 163, 184, 0.34)",
    borderwidth: 0,
    font: { size: 11, color: plotTheme?.text ?? "#e5e7eb" },
    itemsizing: "constant",
    itemwidth: 30,
    tracegroupgap: 0,
    maxheight: 0.38,
  };
}

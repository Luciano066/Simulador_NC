export function buildDensityGrid(xRange, yRange, theta, M = 1.0, gridSize = 90) {
  if (!xRange || !yRange || !Number.isFinite(theta) || theta <= 0) {
    return { x: [], y: [], z: [] };
  }

  const xmin = Math.min(xRange[0], xRange[1]);
  const xmax = Math.max(xRange[0], xRange[1]);
  const ymin = Math.min(yRange[0], yRange[1]);
  const ymax = Math.max(yRange[0], yRange[1]);
  const x = Array.from({ length: gridSize }, (_, index) => xmin + ((xmax - xmin) * index) / (gridSize - 1));
  const y = Array.from({ length: gridSize }, (_, index) => ymin + ((ymax - ymin) * index) / (gridSize - 1));
  const sqrtTheta = Math.sqrt(theta);
  const denominatorScale = Math.PI * Math.PI;
  const z = [];
  let zMax = 0;

  for (const yy of y) {
    const row = [];
    for (const xx of x) {
      const rho = (M * sqrtTheta) / (denominatorScale * (xx * xx + yy * yy + theta) ** 2);
      const value = Math.log10(1 + rho);
      row.push(value);
      if (value > zMax) zMax = value;
    }
    z.push(row);
  }

  if (zMax > 0) {
    for (const row of z) {
      for (let index = 0; index < row.length; index += 1) {
        row[index] /= zMax;
      }
    }
  }

  return { x, y, z };
}

const GLOW_LAYERS = [
  { radius: 1, alpha: 0.025 },
  { radius: 0.86, alpha: 0.035 },
  { radius: 0.72, alpha: 0.05 },
  { radius: 0.59, alpha: 0.07 },
  { radius: 0.47, alpha: 0.095 },
  { radius: 0.36, alpha: 0.125 },
  { radius: 0.26, alpha: 0.165 },
  { radius: 0.17, alpha: 0.22 },
];

export function getMassConcentrationRadius(theta) {
  return Number.isFinite(theta) ? 3 * Math.sqrt(theta) : null;
}

// Âmbar do tema (o mesmo de --amber no index.css), usado nos brilhos em volta do centro.
export const GLOW_RGB = "255, 158, 69";

function circleLayers(radii, alphas) {
  return radii.map((radius, index) => ({
    type: "circle",
    xref: "x",
    yref: "y",
    x0: -radius,
    y0: -radius,
    x1: radius,
    y1: radius,
    line: { width: 0 },
    fillcolor: `rgba(${GLOW_RGB}, ${alphas[index]})`,
    layer: "below",
  }));
}

export function buildMassGlowShapes(theta) {
  const outerRadius = getMassConcentrationRadius(theta);
  if (!Number.isFinite(outerRadius) || outerRadius <= 0) return [];

  return circleLayers(
    GLOW_LAYERS.map(({ radius }) => outerRadius * radius),
    GLOW_LAYERS.map(({ alpha }) => alpha),
  );
}

// Brilho do horizonte no modo clássico: camadas que ficam mais fortes perto do
// horizonte e somem um pouco depois da esfera de fótons (3M = 1,5 horizonte).
// O disco preto do horizonte é desenhado por cima, então só o anel aparece.
const HORIZON_GLOW_LAYERS = [
  { radius: 1.75, alpha: 0.03 },
  { radius: 1.55, alpha: 0.045 },
  { radius: 1.38, alpha: 0.07 },
  { radius: 1.24, alpha: 0.1 },
  { radius: 1.13, alpha: 0.15 },
  { radius: 1.05, alpha: 0.22 },
];

export function buildHorizonGlowShapes(horizon) {
  if (!Number.isFinite(horizon) || horizon <= 0) return [];

  return circleLayers(
    HORIZON_GLOW_LAYERS.map(({ radius }) => horizon * radius),
    HORIZON_GLOW_LAYERS.map(({ alpha }) => alpha),
  );
}

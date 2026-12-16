import { useMemo, useState } from "react";
import { compactInternalLegend, downsampleXY } from "../utils/plot";
import { ResponsivePlot } from "./ResponsivePlot";

// Acima disso a curva não fica visualmente mais suave, só mais lenta de desenhar.
const MAX_PLOTTED_POTENTIAL_POINTS = 5000;

function finiteLegacyPoints(legacyVeff) {
  return (legacyVeff?.r ?? [])
    .map((r, i) => ({ r, v: legacyVeff?.V_eff?.[i] }))
    .filter((point) => point.r > 0 && Number.isFinite(point.r) && Number.isFinite(point.v));
}

const EMPTY_CRITICAL_POINTS = Object.freeze({ maxima: [], minima: [] });

function paddedRange(low, high, padFraction) {
  if (!Number.isFinite(low) || !Number.isFinite(high)) return undefined;
  const span = Math.max(high - low, 0.05 * Math.max(Math.abs(low), Math.abs(high)), 1e-9);
  const pad = padFraction * span;
  return [low - pad, high + pad];
}

// Escala completa: o mínimo e o máximo reais da curva, incluindo a parede perto de r → 0.
function fullRange(values, energy) {
  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  if (Number.isFinite(energy)) {
    low = Math.min(low, energy);
    high = Math.max(high, energy);
  }
  return paddedRange(low, high, 0.08);
}

// Escala de foco: enquadra a linha de energia, os pontos críticos (poço e
// barreira) e o valor no maior r. A parede perto de r → 0, que vai a ±∞, fica
// fora de propósito: incluí-la achata o poço e a linha de energia junto do zero.
function focusRange(values, energy, criticalPoints) {
  const anchors = [
    energy,
    values[values.length - 1],
    ...(criticalPoints.minima ?? []).map((point) => point.V_eff),
    ...(criticalPoints.maxima ?? []).map((point) => point.V_eff),
  ].filter(Number.isFinite);
  if (!anchors.length) return fullRange(values, energy);
  return paddedRange(Math.min(...anchors), Math.max(...anchors), 0.35);
}

function criticalTrace(points, name, symbol, color) {
  const finitePoints = (points ?? []).filter((point) => Number.isFinite(point.r) && Number.isFinite(point.V_eff));
  return {
    x: finitePoints.map((point) => point.r),
    y: finitePoints.map((point) => point.V_eff),
    type: "scatter",
    mode: "markers",
    name,
    marker: { size: 8, symbol, color },
  };
}

export function LegacyNcPotentialPlot({ legacyVeff, loading = false, resizeKey, plotTheme, baseLayout, axisBase }) {
  const [showFullWell, setShowFullWell] = useState(false);
  const energy = legacyVeff?.meta?.energy_level ?? null;
  const theta = legacyVeff?.meta?.theta ?? null;
  const thetaForBand = Number.isFinite(theta) ? theta : 0;
  const massConcentrationRadius = Number.isFinite(legacyVeff?.meta?.mass_concentration_radius)
    ? legacyVeff.meta.mass_concentration_radius
    : 3.0 * Math.sqrt(Math.max(thetaForBand, 0));
  const criticalPoints = legacyVeff?.meta?.critical_points ?? EMPTY_CRITICAL_POINTS;
  const points = useMemo(() => finiteLegacyPoints(legacyVeff), [legacyVeff]);
  const rValues = useMemo(() => points.map((point) => point.r), [points]);
  const vValues = useMemo(() => points.map((point) => point.v), [points]);
  const plotted = useMemo(
    () => downsampleXY(rValues, vValues, MAX_PLOTTED_POTENTIAL_POINTS),
    [rValues, vValues],
  );
  // A linha de energia é horizontal: as duas pontas bastam.
  const energyLine = useMemo(() => {
    if (!Number.isFinite(energy) || !rValues.length) return { x: [], y: [] };
    return { x: [rValues[0], rValues[rValues.length - 1]], y: [energy, energy] };
  }, [energy, rValues]);
  // A escala usa todos os pontos, não só os desenhados, para não perder extremos.
  const yRange = useMemo(
    () => (showFullWell ? fullRange(vValues, energy) : focusRange(vValues, energy, criticalPoints)),
    [criticalPoints, energy, showFullWell, vValues],
  );
  const xRange = useMemo(() => {
    let xmax = Number.isFinite(massConcentrationRadius) ? massConcentrationRadius : 0;
    for (const value of rValues) {
      if (value > xmax) xmax = value;
    }
    return [0, xmax > 0 ? xmax : 1];
  }, [massConcentrationRadius, rValues]);
  const hasPotentialData = points.length > 0;

  return (
    <article>
      <div className="programa">
        <div className="plot-card-header">
          <h3 className="card-heading">Potencial efetivo não comutativo</h3>
          <label className="field inline-check" htmlFor="legacy-show-full-well">
            <input
              id="legacy-show-full-well"
              type="checkbox"
              checked={showFullWell}
              onChange={(event) => setShowFullWell(event.target.checked)}
            />
            Mostrar poço completo
          </label>
        </div>
        {hasPotentialData ? (
          <ResponsivePlot
              resizeKey={resizeKey}
              data={[
                {
                  x: plotted.x,
                  y: plotted.y,
                  type: "scatter",
                  mode: "lines",
                  name: "V_eff NC",
                },
                {
                  x: energyLine.x,
                  y: energyLine.y,
                  type: "scatter",
                  mode: "lines",
                  line: { color: plotTheme.energy, width: 1.5, dash: "dash" },
                  name: legacyVeff?.meta?.energy_line_convention ?? (legacyVeff?.meta?.particle === "photon" ? "1/b^2" : "E"),
                },
                criticalTrace(criticalPoints.maxima ?? [], "máximos", "triangle-up", plotTheme.marker ?? plotTheme.accent),
                criticalTrace(criticalPoints.minima ?? [], "mínimos", "triangle-down", plotTheme.energy ?? "#ffe2a6"),
              ]}
              layout={{
                ...baseLayout,
                title: "Potencial efetivo não comutativo",
                legend: compactInternalLegend(plotTheme),
                xaxis: { title: { text: "r" }, range: xRange, ...axisBase },
                yaxis: {
                  title: { text: "V_eff(r)" },
                  ...axisBase,
                  range: yRange,
                },
                shapes: [
                  {
                    type: "rect",
                    x0: 0,
                    x1: massConcentrationRadius,
                    y0: 0,
                    y1: 1,
                    xref: "x",
                    yref: "paper",
                    layer: "below",
                    line: { width: 0 },
                    fillcolor: "rgba(255, 158, 69, 0.12)",
                  },
                  {
                    type: "line",
                    x0: massConcentrationRadius,
                    x1: massConcentrationRadius,
                    y0: 0,
                    y1: 1,
                    xref: "x",
                    yref: "paper",
                    line: { width: 1.5, dash: "dash", color: "rgba(255, 176, 102, 0.75)" },
                  },
                ],
                annotations: [
                  {
                    // Ancorado logo à direita da linha tracejada: centralizado na
                    // faixa, que é estreita, o texto saía cortado pela borda esquerda.
                    x: massConcentrationRadius,
                    xanchor: "left",
                    xshift: 4,
                    y: 0.96,
                    xref: "x",
                    yref: "paper",
                    text: "Concentração máxima",
                    showarrow: false,
                    align: "left",
                    font: { size: 11, color: plotTheme.text },
                    bgcolor: plotTheme.paper,
                    opacity: 0.82,
                    borderpad: 3,
                  },
                ],
              }}
            />
        ) : (
          <div className="graf1 plot-card">
            <div className="empty-plot">
              {loading
                ? "Calculando potencial…"
                : "Nenhum dado de potencial recebido ainda. Clique em Gerar simulação."}
            </div>
          </div>
        )}

        {legacyVeff && hasPotentialData && (
          <div className="valor">
            potencial points: <strong>{points.length}</strong>
            {Number.isFinite(energy) ? <> | nível: <strong>{Number(energy).toFixed(6)}</strong></> : null}
            {Number.isFinite(legacyVeff.meta?.r_min) && Number.isFinite(legacyVeff.meta?.r_max) ? (
              <> | r: <strong>{Number(legacyVeff.meta.r_min).toFixed(3)} a {Number(legacyVeff.meta.r_max).toFixed(3)}</strong></>
            ) : null}
            {Number.isFinite(legacyVeff.meta?.V_min) ? <> | V_min: <strong>{Number(legacyVeff.meta.V_min).toExponential(3)}</strong></> : null}
            {Number.isFinite(legacyVeff.meta?.V_max) ? <> | V_max: <strong>{Number(legacyVeff.meta.V_max).toExponential(3)}</strong></> : null}
            {Number.isFinite(massConcentrationRadius) ? <> | r_massa: <strong>{Number(massConcentrationRadius).toFixed(4)}</strong></> : null}
            {" | "}máximos: <strong>{criticalPoints.maxima?.length ?? 0}</strong>
            {" | "}mínimos: <strong>{criticalPoints.minima?.length ?? 0}</strong>
          </div>
        )}

        <p className="note">
          {showFullWell
            ? "Escala completa: mínimo e máximo reais da curva, incluindo a parede perto de r = 0."
            : "Foco no poço: a escala enquadra a linha de energia e os pontos críticos; a parede perto de r = 0 sai do gráfico."}
        </p>
      </div>
    </article>
  );
}

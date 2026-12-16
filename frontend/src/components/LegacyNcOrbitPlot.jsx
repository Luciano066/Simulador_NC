import { useMemo } from "react";
import { buildMassGlowShapes, getMassConcentrationRadius } from "../utils/ncDensity";
import { compactInternalLegend, computeRange } from "../utils/plot";
import { ErrorMessage } from "./ErrorMessage";
import { ResponsivePlot } from "./ResponsivePlot";

function downsampleWithBreaks(x, y, maxPoints = 7000) {
  const n = Math.min(x.length, y.length);
  const finiteCount = Array.from({ length: n }, (_, i) => i).filter((i) => Number.isFinite(x[i]) && Number.isFinite(y[i])).length;
  const step = Math.max(1, Math.ceil(finiteCount / maxPoints));
  const xd = [];
  const yd = [];
  let finiteIndex = 0;
  let lastWasBreak = false;

  for (let i = 0; i < n; i += 1) {
    const xi = x[i];
    const yi = y[i];
    const finite = Number.isFinite(xi) && Number.isFinite(yi);
    if (!finite) {
      if (!lastWasBreak && xd.length > 0) {
        xd.push(Number.NaN);
        yd.push(Number.NaN);
        lastWasBreak = true;
      }
      continue;
    }

    if (finiteIndex % step === 0) {
      xd.push(xi);
      yd.push(yi);
      lastWasBreak = false;
    }
    finiteIndex += 1;
  }

  return { x: xd, y: yd };
}

function fmt(value, digits = 3) {
  return Number.isFinite(value) ? Number(value).toExponential(digits) : "n/a";
}

function circleTrace(radius, count = 160) {
  if (!Number.isFinite(radius) || radius <= 0) return { x: [], y: [] };
  const x = [];
  const y = [];
  for (let index = 0; index <= count; index += 1) {
    const angle = (2 * Math.PI * index) / count;
    x.push(radius * Math.cos(angle));
    y.push(radius * Math.sin(angle));
  }
  return { x, y };
}

export function LegacyNcOrbitPlot({ legacyTraj, loading = false, resizeKey, plotTheme, baseLayout, axisBase }) {
  const { x: xPlot, y: yPlot } = downsampleWithBreaks(legacyTraj?.x ?? [], legacyTraj?.y ?? [], 7000);
  const finiteTrajectoryPoints = xPlot
    .map((x, index) => ({ x, y: yPlot[index] }))
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  const hasTrajectoryData =
    finiteTrajectoryPoints.length > 0 &&
    finiteTrajectoryPoints.every((point) => Math.hypot(point.x, point.y) > 0);
  const theta = legacyTraj?.meta?.theta ?? null;
  const massConcentrationRadius = getMassConcentrationRadius(theta);
  const densityRangeRadius = Math.max(
    Number.isFinite(massConcentrationRadius) ? massConcentrationRadius : 0,
    Number.isFinite(legacyTraj?.meta?.capture_radius) ? legacyTraj.meta.capture_radius : 0,
  );
  const ranges = computeRange(
    [...xPlot, -densityRangeRadius, densityRangeRadius],
    [...yPlot, -densityRangeRadius, densityRangeRadius],
    0.12,
  );
  const massGlowShapes = useMemo(() => buildMassGlowShapes(theta), [theta]);
  const massCircleTrace = useMemo(() => circleTrace(massConcentrationRadius), [massConcentrationRadius]);
  const captureRadius = legacyTraj?.meta?.capture_radius ?? 2.0;
  const forbiddenFraction = legacyTraj?.meta?.forbidden_fraction ?? null;
  const warning = legacyTraj?.meta?.warning ?? null;
  const massCircle =
    Number.isFinite(massConcentrationRadius) && massConcentrationRadius > 0
      ? {
          type: "circle",
          xref: "x",
          yref: "y",
          x0: -massConcentrationRadius,
          y0: -massConcentrationRadius,
          x1: massConcentrationRadius,
          y1: massConcentrationRadius,
          line: { width: 2, dash: "dot", color: "rgba(255, 226, 166, 0.85)" },
        }
      : null;
  const captureCircle = Number.isFinite(captureRadius)
    ? {
        type: "circle",
        xref: "x",
        yref: "y",
        x0: -captureRadius,
        y0: -captureRadius,
        x1: captureRadius,
        y1: captureRadius,
        line: { width: 2, dash: "dash", color: plotTheme.accent },
        fillcolor: plotTheme.horizonFill,
      }
    : null;

  if (!hasTrajectoryData) {
    return (
      <article>
        <div className="programa">
          <h3 className="card-heading">Órbita não comutativa</h3>
          <div className="graf1 plot-card">
            <div className="empty-plot">
              {loading
                ? "Calculando trajetória…"
                : "Nenhuma trajetória calculada ainda. Clique em Gerar simulação."}
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article>
      <div className="programa">
        <h3 className="card-heading">Órbita não comutativa</h3>
        <ResponsivePlot
            resizeKey={resizeKey}
            data={[
              {
                x: xPlot,
                y: yPlot,
                type: "scatter",
                mode: "lines",
                name: "Trajetória NC",
                line: { color: plotTheme.accent, width: 2 },
                connectgaps: false,
              },
              {
                x: massCircleTrace.x,
                y: massCircleTrace.y,
                type: "scatter",
                mode: "lines",
                name: "Concentração máxima",
                line: { width: 2, dash: "dot", color: "rgba(255, 226, 166, 0.85)" },
                hoverinfo: "skip",
                showlegend: Number.isFinite(massConcentrationRadius) && massConcentrationRadius > 0,
              },
              {
                x: [0],
                y: [0],
                type: "scatter",
                mode: "markers",
                name: "Centro",
                marker: { size: 9, color: plotTheme.text },
              },
            ]}
            layout={{
              ...baseLayout,
              title: "Trajetória orbital não comutativa",
              xaxis: { title: { text: "x" }, range: ranges?.xRange, ...axisBase },
              yaxis: { title: { text: "y" }, scaleanchor: "x", scaleratio: 1, range: ranges?.yRange, ...axisBase },
              legend: compactInternalLegend(plotTheme, "left"),
              hovermode: "closest",
              uirevision: "keep-zoom",
              shapes: [...massGlowShapes, captureCircle, massCircle].filter(Boolean),
            }}
          />

        {legacyTraj?.meta && (
          <div className="valor">
            points_returned: <strong>{legacyTraj.meta.points_returned}</strong>
            {" | "}points_plotted: <strong>{xPlot.length}</strong>
            {" | "}captured: <strong>{String(Boolean(legacyTraj.meta.captured))}</strong>
            {" | "}retorno: <strong>{String(Boolean(legacyTraj.meta.returned))}</strong>
            {" | "}fim: <strong>{legacyTraj.meta.termination_reason ?? "u_max"}</strong>
            {" | "}forbidden: <strong>{Number.isFinite(forbiddenFraction) ? forbiddenFraction.toFixed(4) : "n/a"}</strong>
            {" | "}delta_min: <strong>{fmt(legacyTraj.meta.delta_min)}</strong>
            {" | "}delta_max: <strong>{fmt(legacyTraj.meta.delta_max)}</strong>
            {" | "}r: <strong>{fmt(legacyTraj.meta.r_min_orbit, 2)} a {fmt(legacyTraj.meta.r_max_orbit, 2)}</strong>
            {Number.isFinite(massConcentrationRadius) ? (
              <>{" | "}r_massa: <strong>{Number(massConcentrationRadius).toFixed(4)}</strong></>
            ) : null}
          </div>
        )}

        <ErrorMessage label="Diagnóstico" message={warning} />
      </div>
    </article>
  );
}

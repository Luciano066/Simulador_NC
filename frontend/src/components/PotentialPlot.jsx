import { memo } from "react";
import { compactInternalLegend } from "../utils/plot";
import { ResponsivePlot } from "./ResponsivePlot";

export const PotentialPlot = memo(function PotentialPlot({ simulation, plotTheme, baseLayout, axisBase }) {
  const veff = simulation?.potential;
  const energyParam = simulation?.energyParam;
  const energyLabel = simulation?.energyLabel;
  const critPoints = simulation?.critPoints ?? [];
  const potentialStats = simulation?.potentialStats;

  return (
    <article>
      <div className="programa">
        <h3 className="card-heading">Potencial efetivo clássico</h3>
        <ResponsivePlot
            data={[
              {
                x: veff?.r ?? [],
                y: veff?.U_eff ?? veff?.V_eff2 ?? [],
                type: "scatter",
                mode: "lines",
                name: "U_eff(r)",
              },
              {
                x: veff?.r ?? [],
                y: (veff?.r ?? []).map(() => energyParam),
                type: "scatter",
                mode: "lines",
                name: energyLabel,
              },
              ...(critPoints.length
                ? [
                    {
                      x: critPoints.map((point) => point.r),
                      y: critPoints.map((point) => point.v),
                      type: "scatter",
                      mode: "markers",
                      name: "extremos",
                      marker: { size: 8, color: plotTheme.accent },
                    },
                  ]
                : []),
            ]}
            layout={{
              ...baseLayout,
              title: "Potencial efetivo clássico",
              uirevision: simulation?.generationId ?? "initial-pending",
              legend: compactInternalLegend(plotTheme),
              xaxis: { title: "r", ...axisBase },
              yaxis: {
                title: "U_eff",
                ...axisBase,
                range:
                  simulation?.params.particle === "massive" ? [-0.5, (potentialStats?.vmax ?? 0) + 0.1] : undefined,
              },
              shapes: simulation
                ? [
                    {
                      type: "line",
                      x0: simulation.horizon,
                      x1: simulation.horizon,
                      y0: 0,
                      y1: 1,
                      xref: "x",
                      yref: "paper",
                      line: { width: 2, dash: "dot", color: plotTheme.accent },
                    },
                    {
                      type: "line",
                      x0: simulation.photonSphere,
                      x1: simulation.photonSphere,
                      y0: 0,
                      y1: 1,
                      xref: "x",
                      yref: "paper",
                      line: { width: 1, dash: "dash", color: plotTheme.grid },
                    },
                  ]
                : [],
            }}
            config={{ responsive: true, displaylogo: false }}
          />

        {veff && (
          <div className="valor">
            potencial points: <strong>{veff.r?.length ?? 0}</strong>
            {veff.meta?.n ? <> | n: <strong>{veff.meta.n}</strong></> : null}
          </div>
        )}

        {simulation && (
          <p className="note">
            Se der &quot;sem orbita&quot;, normalmente e porque <strong>{energyLabel} &lt; U_eff(r0)</strong>{" "}
            (regiao proibida).
          </p>
        )}
      </div>
    </article>
  );
});

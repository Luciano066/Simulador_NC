import { memo } from "react";
import { compactInternalLegend } from "../utils/plot";
import { ResponsivePlot } from "./ResponsivePlot";

// Para corpos massivos, o topo da escala cobre a barreira e também a linha de
// energia: com Ebar acima da barreira, a linha ficava fora do gráfico.
function massiveYRange(potentialStats, energyParam) {
  const barrierTop = potentialStats?.vmax ?? 0;
  const top = Number.isFinite(energyParam) ? Math.max(barrierTop, energyParam) : barrierTop;
  return [-0.5, top + 0.1];
}

export const PotentialPlot = memo(function PotentialPlot({ simulation, resizeKey, plotTheme, baseLayout, axisBase }) {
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
            resizeKey={resizeKey}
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
                line: { color: plotTheme.energy, width: 1.5, dash: "dash" },
              },
              ...(critPoints.length
                ? [
                    {
                      x: critPoints.map((point) => point.r),
                      y: critPoints.map((point) => point.v),
                      type: "scatter",
                      mode: "markers",
                      name: "extremos",
                      marker: { size: 8, color: plotTheme.marker ?? plotTheme.accent },
                    },
                  ]
                : []),
            ]}
            layout={{
              ...baseLayout,
              title: "Potencial efetivo clássico",
              uirevision: simulation?.generationId ?? "initial-pending",
              legend: compactInternalLegend(plotTheme),
              xaxis: { title: { text: "r" }, ...axisBase },
              yaxis: {
                title: { text: "U_eff" },
                ...axisBase,
                range:
                  simulation?.params.particle === "massive" ? massiveYRange(potentialStats, energyParam) : undefined,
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
                      line: { width: 1.5, dash: "dot", color: plotTheme.muted ?? plotTheme.accent },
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
          />

        {veff && (
          <div className="valor">
            potencial points: <strong>{veff.r?.length ?? 0}</strong>
            {veff.meta?.n ? <> | n: <strong>{veff.meta.n}</strong></> : null}
          </div>
        )}

        {simulation && (
          <p className="note">
            Se der &quot;sem órbita&quot;, normalmente é porque <strong>{energyLabel} &lt; U_eff(r0)</strong>{" "}
            (região proibida).
          </p>
        )}
      </div>
    </article>
  );
});

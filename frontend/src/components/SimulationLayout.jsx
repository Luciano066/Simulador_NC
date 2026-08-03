import { SimulatorExplanation } from "./SimulatorExplanation";

export function SimulationLayout({
  modeId,
  plotsStacked = false,
  title,
  description,
  parameters,
  potential,
  orbit,
}) {
  const titleId = `${modeId}-title`;
  const descriptionId = description ? `${modeId}-description` : undefined;

  return (
    <section
      id={`${modeId}-panel`}
      className="simulation-mode"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
    >
      <div className="mode-heading">
        <h2 id={titleId}>{title}</h2>
        {description ? <p id={descriptionId} className="mode-description">{description}</p> : null}
      </div>

      <main className="simulation-layout">
        <div className="parameter-row">{parameters}</div>
        <div
          className={`plots-grid ${plotsStacked ? "is-stacked" : ""}`}
          data-layout={plotsStacked ? "stacked" : "grid"}
        >
          {potential}
          {orbit}
        </div>
        <SimulatorExplanation />
      </main>
    </section>
  );
}

import { SimulatorExplanation } from "./SimulatorExplanation";

export function SimulationLayout({
  modeId,
  title,
  description,
  parameters,
  potential,
  orbit,
}) {
  const titleId = `${modeId}-title`;

  return (
    <section
      id={`${modeId}-panel`}
      className="simulation-mode"
      aria-labelledby={titleId}
    >
      <div className="mode-heading">
        <h2 id={titleId}>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>

      <main className="simulation-layout">
        <div className="parameter-row">{parameters}</div>
        <div className="plots-grid">
          {potential}
          {orbit}
        </div>
        <SimulatorExplanation />
      </main>
    </section>
  );
}

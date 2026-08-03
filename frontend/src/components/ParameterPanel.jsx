import { AdvancedParameters } from "./AdvancedParameters";
import { CompactParameterActions } from "./CompactParameterActions";
import { ErrorMessage } from "./ErrorMessage";
import { InfoBadge } from "./InfoBadge";
import { NumericInput } from "./NumericInput";

export function ParameterPanel({
  collapsed = false,
  onToggleCollapsed,
  advancedExpanded = false,
  onToggleAdvanced,
  draftParams,
  setNum,
  setStr,
  useEnergyParam,
  setUseEnergyParam,
  draftUseEnergyParamForMassive,
  autoRange,
  setAutoRange,
  draftRMinUsed,
  draftRMaxUsed,
  appliedSimulation,
  hasPendingChanges,
  orbitLoading,
  potentialLoading,
  runSimulation,
  resetDefaults,
  orbitErr,
  potentialErr,
}) {
  const loading = orbitLoading || potentialLoading;
  const appliedParticle = appliedSimulation?.params.particle ?? "massive";
  const isMassiveDraft = draftParams.particle === "massive";
  const draftImpactParameter = draftParams.E !== 0 ? draftParams.L / draftParams.E : Infinity;
  const energyFieldLabel = isMassiveDraft
    ? draftUseEnergyParamForMassive
      ? "Energia reduzida (Ē)"
      : "Energia relativística (E)"
    : "Energia do fóton (E)";
  const contentId = "classic-parameters-content";
  const advancedContentId = "classic-advanced-parameters";
  const hasError = Boolean(orbitErr || potentialErr);

  return (
    <article className={`parameter-card ${collapsed ? "is-collapsed" : ""}`} aria-busy={loading}>
      <div className="programa">
        <div className="card-title-row">
          <div>
            <p className="eyebrow">Entrada</p>
            <h3 className="card-heading">Parâmetros</h3>
          </div>
          <div className="panel-header-actions">
            <InfoBadge>{appliedParticle === "massive" ? "Massiva" : "Foton"}</InfoBadge>
            <button
              type="button"
              className="panel-toggle"
              aria-expanded={!collapsed}
              aria-controls={contentId}
              onClick={onToggleCollapsed}
            >
              {collapsed ? "Mostrar parâmetros" : "Ocultar parâmetros"}
              <span aria-hidden="true">{collapsed ? "▾" : "▴"}</span>
            </button>
          </div>
        </div>

        {collapsed && (
          <CompactParameterActions
            loading={loading}
            hasPendingChanges={hasPendingChanges}
            errors={[
              { label: "Órbita", message: orbitErr },
              { label: "Potencial", message: potentialErr },
            ]}
            onGenerate={runSimulation}
          />
        )}

        <div id={contentId} className="parameter-content" hidden={collapsed}>
          <section className="parameter-section" aria-labelledby="classic-primary-parameters-heading">
            <h4 id="classic-primary-parameters-heading" className="parameter-section-heading">
              Parâmetros principais
            </h4>
            <div className="input">
            <div
              className="primary-parameters parameter-grid input-grid primary-parameter-grid"
              data-testid="classic-primary-parameters"
            >
              <label className="field">
                Tipo de partícula
                <select className="css-input" value={draftParams.particle} onChange={setStr("particle")}>
                  <option value="massive">Corpo massivo</option>
                  <option value="photon">Fóton</option>
                </select>
              </label>

              <label className="field">
                Massa do buraco negro (M)
                <NumericInput
                  className="css-input"
                  step="0.1"
                  value={draftParams.M}
                  onChange={setNum("M")}
                  aria-describedby="classic-mass-help"
                />
                <input
                  aria-label="Massa do buraco negro (controle deslizante)"
                  aria-describedby="classic-mass-help"
                  className="range-input mobile-slider"
                  type="range"
                  min="0.1"
                  max="5"
                  step="0.1"
                  value={draftParams.M}
                  onChange={setNum("M")}
                />
                <small id="classic-mass-help">Define a escala do campo gravitacional.</small>
              </label>

              <label className="field">
                {energyFieldLabel}
                <NumericInput
                  className="css-input"
                  step="0.01"
                  value={draftParams.E}
                  onChange={setNum("E")}
                  aria-describedby="classic-energy-help"
                />
                <small id="classic-energy-help">
                  {draftUseEnergyParamForMassive
                    ? "Energia reduzida: Ebar = (E^2 - 1)/2."
                    : isMassiveDraft
                      ? "Energia específica enviada diretamente ao simulador."
                      : "Para fóton, E combina com L no parâmetro de impacto."}
                </small>
              </label>

              <label className="field">
                Momento angular (L)
                <NumericInput
                  className="css-input"
                  step="0.1"
                  value={draftParams.L}
                  onChange={setNum("L")}
                  aria-describedby="classic-angular-momentum-help"
                />
                <input
                  aria-label="Momento angular (controle deslizante)"
                  aria-describedby="classic-angular-momentum-help"
                  className="range-input mobile-slider"
                  type="range"
                  min="0.1"
                  max="12"
                  step="0.1"
                  value={draftParams.L}
                  onChange={setNum("L")}
                />
                <small id="classic-angular-momentum-help">
                  {isMassiveDraft ? "Controla a barreira centrífuga." : "Controla o movimento orbital do fóton."}
                </small>
                {!isMassiveDraft && (
                  <output className="derived-parameter-output" aria-live="polite">
                    b = L / E: <strong>{Number.isFinite(draftImpactParameter) ? draftImpactParameter.toFixed(3) : "inf"}</strong>
                  </output>
                )}
              </label>

              <label className="field">
                Raio inicial (r₀)
                <NumericInput
                  className="css-input"
                  step="0.1"
                  value={draftParams.r0}
                  onChange={setNum("r0")}
                  aria-describedby="classic-initial-radius-help"
                />
                <small id="classic-initial-radius-help">Ponto radial onde a integração da órbita começa.</small>
              </label>

              <label className="field">
                Sentido inicial
                <select className="css-input" value={draftParams.radial_sign} onChange={setStr("radial_sign")}>
                  <option value="in">Aproximando-se</option>
                  <option value="out">Afastando-se</option>
                </select>
              </label>

              <label className="field">
                Número máximo de voltas
                <NumericInput
                  className="css-input"
                  min="1"
                  max="20"
                  step="1"
                  value={draftParams.turns}
                  onChange={setNum("turns")}
                  aria-describedby="classic-turns-help"
                />
                <small id="classic-turns-help">Define o intervalo angular calculado para a trajetória.</small>
              </label>
            </div>
          </div>
          </section>

          <AdvancedParameters
            id={advancedContentId}
            expanded={advancedExpanded}
            onToggle={onToggleAdvanced}
          >
            <div className="input">
              <div className="advanced-parameters-grid parameter-grid input-grid advanced-parameter-grid">
                {isMassiveDraft && (
                  <label className="field check-field advanced-check-field">
                    <input
                      type="checkbox"
                      checked={useEnergyParam}
                      onChange={(event) => setUseEnergyParam(event.target.checked)}
                      aria-label="Usar Ebar"
                      aria-describedby="classic-energy-convention-help"
                    />
                    <span className="check-copy">
                      <span>Usar Ebar</span>
                      <small id="classic-energy-convention-help">Alterna entre Ebar e a energia específica E.</small>
                    </span>
                  </label>
                )}

                <label className="field check-field advanced-check-field">
                  <input
                    type="checkbox"
                    checked={autoRange}
                    onChange={(event) => setAutoRange(event.target.checked)}
                    aria-label="Ajustar automaticamente o intervalo do potencial"
                    aria-describedby="classic-auto-range-help"
                  />
                  <span className="check-copy">
                    <span>Ajustar automaticamente o intervalo do potencial</span>
                    <small id="classic-auto-range-help">
                      {autoRange
                        ? `Faixa calculada: ${draftRMinUsed.toFixed(3)} a ${draftRMaxUsed.toFixed(3)}.`
                        : "Permite definir manualmente a faixa do potencial."}
                    </small>
                  </span>
                </label>

                <label className="field">
                  Pontos usados na trajetória
                  <NumericInput
                    className="css-input"
                    step="100"
                    value={draftParams.n}
                    onChange={setNum("n")}
                    aria-describedby="classic-orbit-points-help"
                  />
                  <small id="classic-orbit-points-help">Valores maiores deixam a curva mais suave, mas aumentam o cálculo.</small>
                </label>

                {!autoRange && (
                  <>
                    <label className="field">
                      r_min (Veff)
                      <NumericInput
                        className="css-input"
                        step="0.1"
                        value={draftParams.r_min}
                        onChange={setNum("r_min")}
                        aria-describedby="classic-r-min-help"
                      />
                      <small id="classic-r-min-help">Limite inferior da faixa do potencial efetivo.</small>
                    </label>

                    <label className="field">
                      r_max (Veff)
                      <NumericInput
                        className="css-input"
                        step="1"
                        value={draftParams.r_max}
                        onChange={setNum("r_max")}
                        aria-describedby="classic-r-max-help"
                      />
                      <small id="classic-r-max-help">Limite superior da faixa do potencial efetivo.</small>
                    </label>
                  </>
                )}

                <label className="field">
                  Pontos usados no potencial
                  <NumericInput
                    className="css-input"
                    step="100"
                    value={draftParams.n_veff}
                    onChange={setNum("n_veff")}
                    aria-describedby="classic-potential-points-help"
                  />
                  <small id="classic-potential-points-help">Valores maiores deixam a curva mais suave, mas aumentam o cálculo.</small>
                </label>
              </div>
            </div>
          </AdvancedParameters>

          {!collapsed && (
            <div className="action-row">
              <button
                type="button"
                onClick={runSimulation}
                disabled={loading}
                className="click primary-action"
              >
                {loading ? "Calculando..." : "Gerar simulacao"}
              </button>
              <button type="button" onClick={resetDefaults} disabled={loading} className="click secondary-action">
                Restaurar padrao
              </button>
            </div>
          )}

          {!collapsed && loading && (
            <span className="visually-hidden" role="status" aria-live="polite">
              Calculando simulação…
            </span>
          )}

          {hasPendingChanges && (
            <p className="note" role="status" data-testid="pending-changes">
              Há alterações não aplicadas. Clique em Gerar simulação.
            </p>
          )}

          {appliedSimulation && (
            <div
              className="valor applied-summary"
              data-testid="applied-metadata"
              data-particle={appliedSimulation.params.particle}
              data-turns={appliedSimulation.params.turns}
              data-phi-max={appliedSimulation.phiMax}
              data-horizon={appliedSimulation.horizon}
              data-impact-parameter={Number.isFinite(appliedSimulation.b) ? appliedSimulation.b : "inf"}
              data-applied-energy={
                Number.isFinite(appliedSimulation.energyParam) ? appliedSimulation.energyParam : undefined
              }
              data-energy-label={appliedSimulation.energyLabel}
              data-energy-param={Number.isFinite(appliedSimulation.energyParam) ? appliedSimulation.energyParam : undefined}
              data-critical-impact-parameter={
                appliedSimulation.params.particle === "photon" ? appliedSimulation.bcrit : undefined
              }
            >
              <p className="applied-summary-label">Resultado aplicado</p>
              <dl className="applied-summary-grid">
                <div>
                  <dt>Partícula:</dt>
                  <dd>{appliedSimulation.params.particle === "massive" ? "Corpo massivo" : "Fóton"}</dd>
                </div>
                <div>
                  <dt>Horizonte:</dt>
                  <dd>{appliedSimulation.horizon.toFixed(3)} (2M)</dd>
                </div>
                <div>
                  <dt>b:</dt>
                  <dd>{Number.isFinite(appliedSimulation.b) ? appliedSimulation.b.toFixed(3) : "inf"}</dd>
                </div>
                <div>
                  <dt>Energia aplicada:</dt>
                  <dd>
                    {Number.isFinite(appliedSimulation.energyParam) ? appliedSimulation.energyParam.toFixed(3) : "-"}
                    {appliedSimulation.energyLabel ? ` (${appliedSimulation.energyLabel})` : ""}
                  </dd>
                </div>
              </dl>
              <details className="technical-details">
                <summary>Detalhes técnicos</summary>
                <p className="technical-details-copy">
                  phi_max = <strong>{appliedSimulation.phiMax.toFixed(3)}</strong> rad (turns = {appliedSimulation.params.turns}) | b = L/E =
                  <strong> {Number.isFinite(appliedSimulation.b) ? appliedSimulation.b.toFixed(3) : "inf"}</strong>
                  {appliedSimulation.params.particle === "massive" && (
                    <>
                      {" | "}{appliedSimulation.energyLabel} = <strong>{Number.isFinite(appliedSimulation.energyParam) ? appliedSimulation.energyParam.toFixed(3) : "-"}</strong>
                    </>
                  )}
                  {appliedSimulation.params.particle === "photon" && (
                    <> | b_crit ~= <strong>{appliedSimulation.bcrit.toFixed(3)}</strong></>
                  )}
                </p>
              </details>
            </div>
          )}
        </div>

        {hasError && (
          <div className="panel-errors">
            <ErrorMessage label="Órbita" message={orbitErr} />
            <ErrorMessage label="Potencial" message={potentialErr} />
          </div>
        )}
      </div>
    </article>
  );
}

import { AdvancedParameters } from "./AdvancedParameters";
import { CompactParameterActions } from "./CompactParameterActions";
import { ErrorMessage } from "./ErrorMessage";
import { InfoBadge } from "./InfoBadge";
import { NumericInput } from "./NumericInput";

export function LegacyNcParameterPanel({
  collapsed = false,
  onToggleCollapsed,
  advancedExpanded = false,
  onToggleAdvanced,
  legacyParams,
  legacyTraj,
  legacyVeff,
  setLegacyNum,
  setLegacyStr,
  setLegacyBool,
  applyLegacyPreset,
  runLegacySimulation,
  resetLegacyDefaults,
  legacyOrbitLoading,
  legacyPotentialLoading,
  legacyOrbitErr,
  legacyPotentialErr,
  hasPendingChanges,
}) {
  const rst = legacyTraj?.meta?.rst ?? legacyVeff?.meta?.rst ?? legacyParams.rst;
  const energy = legacyTraj?.meta?.energy_level ?? legacyVeff?.meta?.energy_level ?? null;
  const terminationReason = legacyTraj?.meta?.termination_reason ?? null;
  const appliedMeta = legacyTraj?.meta ?? legacyVeff?.meta ?? null;
  const appliedParticle = appliedMeta?.particle ?? legacyParams.particle;
  const appliedTheta = appliedMeta?.theta ?? legacyParams.theta;
  const loading = legacyOrbitLoading || legacyPotentialLoading;
  const isMassiveDraft = legacyParams.particle === "massive";
  const contentId = "legacy-parameters-content";
  const advancedContentId = "legacy-advanced-parameters";
  const hasError = Boolean(legacyOrbitErr || legacyPotentialErr);

  return (
    <article className={`parameter-card ${collapsed ? "is-collapsed" : ""}`} aria-busy={loading}>
      <div className="programa">
        <div className="card-title-row">
          <div>
            <p className="eyebrow">Entrada</p>
            <h3 className="card-heading">Parâmetros</h3>
          </div>
          <div className="panel-header-actions">
            <InfoBadge tone="accent">NC</InfoBadge>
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
              { label: "Órbita não comutativa", message: legacyOrbitErr },
              { label: "Potencial não comutativo", message: legacyPotentialErr },
            ]}
            onGenerate={runLegacySimulation}
          />
        )}

        <div id={contentId} className="parameter-content" hidden={collapsed}>
          <section className="parameter-section" aria-labelledby="legacy-primary-parameters-heading">
            <h4 id="legacy-primary-parameters-heading" className="parameter-section-heading">
              Parâmetros principais
            </h4>
            <div className="input">
              <div
                className="primary-parameters parameter-grid input-grid primary-parameter-grid"
                data-testid="legacy-primary-parameters"
              >
                <label className="field">
                  Tipo de partícula
                  <select className="css-input" value={legacyParams.particle} onChange={setLegacyStr("particle")}>
                    <option value="massive">Corpo massivo</option>
                    <option value="photon">Fóton</option>
                  </select>
                </label>

                <label className="field">
                  Parâmetro de não comutatividade (θ)
                  <NumericInput
                    className="css-input"
                    step="0.001"
                    value={legacyParams.theta}
                    onChange={setLegacyNum("theta")}
                    aria-describedby="legacy-theta-help"
                  />
                  <input
                    aria-label="Parâmetro de não comutatividade (controle deslizante)"
                    aria-describedby="legacy-theta-help"
                    className="range-input"
                    type="range"
                    min="0.001"
                    max="0.2"
                    step="0.001"
                    value={legacyParams.theta}
                    onChange={setLegacyNum("theta")}
                  />
                  <small id="legacy-theta-help">Controla a intensidade da correção não comutativa.</small>
                </label>

                {isMassiveDraft ? (
                  <>
                    <label className="field">
                      Momento angular (L)
                      <NumericInput
                        className="css-input"
                        step="0.01"
                        value={legacyParams.L}
                        onChange={setLegacyNum("L")}
                        aria-describedby="legacy-angular-momentum-help"
                      />
                      <input
                        aria-label="Momento angular (controle deslizante)"
                        aria-describedby="legacy-angular-momentum-help"
                        className="range-input mobile-slider"
                        type="range"
                        min="0.1"
                        max="10"
                        step="0.01"
                        value={legacyParams.L}
                        onChange={setLegacyNum("L")}
                      />
                      <small id="legacy-angular-momentum-help">Controla o movimento orbital.</small>
                    </label>

                    <label className="field">
                      Energia (E)
                      <NumericInput
                        className="css-input"
                        step="0.01"
                        value={legacyParams.E}
                        onChange={setLegacyNum("E")}
                        aria-describedby="legacy-energy-help"
                      />
                      <small id="legacy-energy-help">Define o nível de energia do movimento.</small>
                    </label>
                  </>
                ) : (
                  <label className="field">
                    Parâmetro de impacto (b)
                    <NumericInput
                      className="css-input"
                      step="0.1"
                      value={legacyParams.b}
                      onChange={setLegacyNum("b")}
                      aria-describedby="legacy-impact-help"
                    />
                    <small id="legacy-impact-help">Controla a aproximação do fóton ao centro.</small>
                  </label>
                )}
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
                {isMassiveDraft ? (
                  <label className="field">
                    Parâmetro de impacto (b)
                    <NumericInput
                      className="css-input"
                      step="0.1"
                      value={legacyParams.b}
                      onChange={setLegacyNum("b")}
                      aria-describedby="legacy-impact-help"
                    />
                    <small id="legacy-impact-help">Controla a aproximação do fóton ao centro.</small>
                  </label>
                ) : (
                  <>
                    <label className="field">
                      Energia (E)
                      <NumericInput
                        className="css-input"
                        step="0.01"
                        value={legacyParams.E}
                        onChange={setLegacyNum("E")}
                        aria-describedby="legacy-energy-help"
                      />
                      <small id="legacy-energy-help">Define o nível de energia do movimento.</small>
                    </label>

                    <label className="field">
                      Momento angular (L)
                      <NumericInput
                        className="css-input"
                        step="0.01"
                        value={legacyParams.L}
                        onChange={setLegacyNum("L")}
                        aria-describedby="legacy-angular-momentum-help"
                      />
                      <input
                        aria-label="Momento angular (controle deslizante)"
                        aria-describedby="legacy-angular-momentum-help"
                        className="range-input mobile-slider"
                        type="range"
                        min="0.1"
                        max="10"
                        step="0.01"
                        value={legacyParams.L}
                        onChange={setLegacyNum("L")}
                      />
                      <small id="legacy-angular-momentum-help">Controla o movimento orbital.</small>
                    </label>
                  </>
                )}

                <fieldset className="advanced-parameter-group">
                  <legend>Raio inicial da órbita</legend>
                  <div className="advanced-parameter-group-grid">
                    <label className="field check-field advanced-check-field">
                      <input
                        type="checkbox"
                        checked={legacyParams.auto_rst}
                        onChange={setLegacyBool("auto_rst")}
                        aria-label="Escolher automaticamente"
                        aria-describedby="legacy-auto-rst-help"
                      />
                      <span className="check-copy">
                        <span>Escolher automaticamente</span>
                        <small id="legacy-auto-rst-help">Usa o raio recomendado pelo modelo para os valores atuais.</small>
                      </span>
                    </label>

                    {!legacyParams.auto_rst && (
                      <label className="field">
                        Raio inicial (rst)
                        <NumericInput
                          className="css-input"
                          step="0.1"
                          value={legacyParams.rst}
                          onChange={setLegacyNum("rst")}
                          aria-describedby="legacy-rst-help"
                        />
                        <small id="legacy-rst-help">Define manualmente o raio inicial da órbita.</small>
                      </label>
                    )}
                  </div>
                </fieldset>

                <label className="field">
                  Limite de captura
                  <NumericInput
                    className="css-input"
                    step="0.1"
                    value={legacyParams.capture_radius}
                    onChange={setLegacyNum("capture_radius")}
                    aria-describedby="legacy-capture-radius-help"
                  />
                  <small id="legacy-capture-radius-help">Encerra a trajetória quando esse raio é atingido.</small>
                </label>

                <label className="field">
                  Limite orbital legado
                  <NumericInput
                    className="css-input"
                    step="1"
                    value={legacyParams.norbit}
                    onChange={setLegacyNum("norbit")}
                    aria-describedby="legacy-norbit-help"
                  />
                  <small id="legacy-norbit-help">Parâmetro mantido para compatibilidade com o modelo original.</small>
                </label>

                <label className="field">
                  Pontos usados na trajetória
                  <NumericInput
                    className="css-input"
                    step="100"
                    value={legacyParams.n}
                    onChange={setLegacyNum("n")}
                    aria-describedby="legacy-orbit-points-help"
                  />
                  <small id="legacy-orbit-points-help">Valores maiores deixam a curva mais suave, mas aumentam o cálculo.</small>
                </label>

                <label className="field">
                  Menor raio do potencial
                  <NumericInput
                    className="css-input"
                    step="0.001"
                    value={legacyParams.r_min}
                    onChange={setLegacyNum("r_min")}
                    aria-describedby="legacy-r-min-help"
                  />
                  <small id="legacy-r-min-help">Define onde começa a faixa radial do potencial.</small>
                </label>

                <label className="field">
                  Pontos usados no potencial
                  <NumericInput
                    className="css-input"
                    step="1000"
                    value={legacyParams.n_veff}
                    onChange={setLegacyNum("n_veff")}
                    aria-describedby="legacy-potential-points-help"
                  />
                  <small id="legacy-potential-points-help">Valores maiores deixam a curva mais suave, mas aumentam o cálculo.</small>
                </label>

                <section className="preset-block" aria-labelledby="legacy-presets-heading">
                  <h5 id="legacy-presets-heading" className="preset-label">Exemplos predefinidos</h5>
                  <p id="legacy-presets-help" className="field-help">
                    Carregar um exemplo substitui os valores ainda não aplicados.
                  </p>
                  <div className="preset-row">
                    <button
                      type="button"
                      onClick={() => applyLegacyPreset("massive")}
                      disabled={loading}
                      className="mini-button"
                      aria-describedby="legacy-presets-help"
                    >
                      Carregar exemplo massivo
                    </button>
                    <button
                      type="button"
                      onClick={() => applyLegacyPreset("photon")}
                      disabled={loading}
                      className="mini-button"
                      aria-describedby="legacy-presets-help"
                    >
                      Carregar exemplo de fóton
                    </button>
                  </div>
                </section>
              </div>
            </div>
          </AdvancedParameters>

          {!collapsed && (
            <div className="action-row">
              <button
                type="button"
                onClick={runLegacySimulation}
                disabled={loading}
                className="click primary-action"
              >
                {loading ? "Calculando..." : "Gerar simulacao"}
              </button>
              <button type="button" onClick={resetLegacyDefaults} disabled={loading} className="click secondary-action">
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
            <p className="note" role="status" data-testid="legacy-pending-changes">
              Há alterações não aplicadas. Clique em Gerar simulação.
            </p>
          )}

          <div
            className="valor applied-summary"
            data-testid="legacy-applied-metadata"
            data-particle={appliedParticle}
            data-theta={appliedTheta}
            data-rst={Number.isFinite(rst) ? rst : "auto"}
            data-energy-level={Number.isFinite(energy) ? energy : undefined}
            data-termination-reason={terminationReason ?? undefined}
          >
            <p className="applied-summary-label">Resumo da simulação</p>
            <dl className="applied-summary-grid">
              <div>
                <dt>Tipo aplicado:</dt>
                <dd>{appliedParticle === "massive" ? "Corpo massivo" : "Fóton"}</dd>
              </div>
              <div>
                <dt>θ aplicado:</dt>
                <dd>{Number.isFinite(appliedTheta) ? Number(appliedTheta).toFixed(3) : "-"}</dd>
              </div>
              <div>
                <dt>rst utilizado:</dt>
                <dd>{Number.isFinite(rst) ? Number(rst).toFixed(3) : "automático"}</dd>
              </div>
              {terminationReason ? (
                <div>
                  <dt>Motivo de término:</dt>
                  <dd>{terminationReason}</dd>
                </div>
              ) : null}
            </dl>
            <details className="technical-details">
              <summary>Detalhes técnicos</summary>
              <p className="technical-details-copy">
                theta = <strong>{Number.isFinite(appliedTheta) ? Number(appliedTheta).toFixed(6) : "-"}</strong>
                {" | "}rst = <strong>{Number.isFinite(rst) ? Number(rst).toFixed(3) : "auto"}</strong>
                {Number.isFinite(energy) ? <>{" | "}nivel = <strong>{Number(energy).toFixed(6)}</strong></> : null}
                {terminationReason ? <>{" | "}fim: <strong>{terminationReason}</strong></> : null}
              </p>
            </details>
          </div>
        </div>

        {hasError && (
          <div className="panel-errors">
            <ErrorMessage label="Órbita não comutativa" message={legacyOrbitErr} />
            <ErrorMessage label="Potencial não comutativo" message={legacyPotentialErr} />
          </div>
        )}
      </div>
    </article>
  );
}

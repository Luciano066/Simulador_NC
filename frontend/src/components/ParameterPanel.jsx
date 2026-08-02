import { CompactParameterActions } from "./CompactParameterActions";
import { ErrorMessage } from "./ErrorMessage";
import { InfoBadge } from "./InfoBadge";

export function ParameterPanel({
  collapsed = false,
  onToggleCollapsed,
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
  const contentId = "classic-parameters-content";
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
          <div className="meta-row">
            <label className="field check-field">
              <input
                type="checkbox"
                checked={useEnergyParam}
                onChange={(event) => setUseEnergyParam(event.target.checked)}
              />
              <span>Usar Ebar</span>
            </label>
            <label className="field check-field">
              <input
                type="checkbox"
                checked={autoRange}
                onChange={(event) => setAutoRange(event.target.checked)}
              />
              <span>Auto r_min/r_max</span>
            </label>
          </div>

          <div className="input">
            <div className="input-grid">
              <label className="field">
                Tipo de particula
                <select className="css-input" value={draftParams.particle} onChange={setStr("particle")}>
                  <option value="massive">Corpo massivo</option>
                  <option value="photon">Foton</option>
                </select>
              </label>

              <label className="field">
                Massa central (M)
                <input className="css-input" type="number" step="0.1" value={draftParams.M} onChange={setNum("M")} />
                <input
                  aria-label="Massa central (controle deslizante)"
                  className="range-input"
                  type="range"
                  min="0.1"
                  max="5"
                  step="0.1"
                  value={draftParams.M}
                  onChange={setNum("M")}
                />
              </label>

              <label className="field">
                Energia {draftUseEnergyParamForMassive ? "(Ebar)" : "(E)"}
                <input className="css-input" type="number" step="0.01" value={draftParams.E} onChange={setNum("E")} />
                {draftUseEnergyParamForMassive && <small>Ebar = (E^2 - 1)/2</small>}
              </label>

              <label className="field">
                Momento angular (L)
                <input className="css-input" type="number" step="0.1" value={draftParams.L} onChange={setNum("L")} />
                <input
                  aria-label="Momento angular (controle deslizante)"
                  className="range-input"
                  type="range"
                  min="0.1"
                  max="12"
                  step="0.1"
                  value={draftParams.L}
                  onChange={setNum("L")}
                />
                <small>Para foton, b = L / E</small>
              </label>

              <label className="field">
                Raio inicial (r0)
                <input className="css-input" type="number" step="0.1" value={draftParams.r0} onChange={setNum("r0")} />
              </label>

              <label className="field">
                Direcao radial
                <select className="css-input" value={draftParams.radial_sign} onChange={setStr("radial_sign")}>
                  <option value="in">in (cair)</option>
                  <option value="out">out (sair)</option>
                </select>
              </label>

              <label className="field">
                Voltas (1-20)
                <input
                  className="css-input"
                  type="number"
                  min="1"
                  max="20"
                  step="1"
                  value={draftParams.turns}
                  onChange={setNum("turns")}
                />
                <input
                  aria-label="Voltas (controle deslizante)"
                  className="range-input"
                  type="range"
                  min="1"
                  max="20"
                  step="1"
                  value={draftParams.turns}
                  onChange={setNum("turns")}
                />
              </label>

              <label className="field">
                Pontos da orbita (n)
                <input className="css-input" type="number" step="100" value={draftParams.n} onChange={setNum("n")} />
              </label>

              <label className="field">
                r_min (Veff)
                <input
                  className="css-input"
                  type="number"
                  step="0.1"
                  value={autoRange ? draftRMinUsed : draftParams.r_min}
                  onChange={setNum("r_min")}
                  disabled={autoRange}
                />
              </label>

              <label className="field">
                r_max (Veff)
                <input
                  className="css-input"
                  type="number"
                  step="1"
                  value={autoRange ? draftRMaxUsed : draftParams.r_max}
                  onChange={setNum("r_max")}
                  disabled={autoRange}
                />
              </label>

              <label className="field">
                Pontos Veff (n)
                <input className="css-input" type="number" step="100" value={draftParams.n_veff} onChange={setNum("n_veff")} />
              </label>
            </div>
          </div>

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
            <div className="valor" data-testid="applied-metadata">
              phi_max = <strong>{appliedSimulation.phiMax.toFixed(3)}</strong> rad (turns = {appliedSimulation.params.turns}) | b = L/E =
              <strong> {Number.isFinite(appliedSimulation.b) ? appliedSimulation.b.toFixed(3) : "inf"}</strong>
              {appliedSimulation.params.particle === "massive" && (
                <> | {appliedSimulation.energyLabel} = <strong>{Number.isFinite(appliedSimulation.energyParam) ? appliedSimulation.energyParam.toFixed(3) : "-"}</strong></>
              )}
              {appliedSimulation.params.particle === "photon" && (
                <> | b_crit ~= <strong>{appliedSimulation.bcrit.toFixed(3)}</strong></>
              )}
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

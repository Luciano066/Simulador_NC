export function CompactParameterActions({
  loading,
  hasPendingChanges,
  errors,
  onGenerate,
}) {
  const errorLabels = errors
    .filter(({ message }) => Boolean(message))
    .map(({ label }) => label.toLowerCase());

  return (
    <div className="panel-compact-bar">
      <button
        type="button"
        onClick={onGenerate}
        disabled={loading}
        className="click primary-action panel-compact-primary"
      >
        {loading ? "Calculando..." : "Gerar simulacao"}
      </button>

      {(loading || hasPendingChanges || errorLabels.length > 0) && (
        <div className="panel-compact-feedback">
          {(loading || hasPendingChanges) && (
            <div className="panel-compact-live" role="status" aria-live="polite" aria-atomic="true">
              {loading && <span className="status-chip is-loading">Calculando simulação…</span>}
              {hasPendingChanges && (
                <span className="status-chip is-pending">Alterações não aplicadas</span>
              )}
            </div>
          )}
          {errorLabels.length > 0 && (
            <span className="status-chip is-error" aria-hidden="true">
              Erro em {errorLabels.join(" e ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function AdvancedParameters({ id, expanded = false, onToggle, children }) {
  const toggleId = `${id}-toggle`;

  return (
    <section className={`advanced-parameters ${expanded ? "is-expanded" : ""}`}>
      <button
        id={toggleId}
        type="button"
        className="advanced-parameters-toggle"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={onToggle}
      >
        <span>{expanded ? "Ocultar opções avançadas" : "Mostrar opções avançadas"}</span>
        <span className="advanced-parameters-chevron" aria-hidden="true">
          {expanded ? "▴" : "▾"}
        </span>
      </button>

      <div
        id={id}
        className="advanced-parameters-content"
        role="region"
        aria-labelledby={toggleId}
        hidden={!expanded}
      >
        {children}
      </div>
    </section>
  );
}

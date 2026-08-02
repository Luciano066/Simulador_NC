const MODES = [
  { id: "classic", label: "Schwarzschild clássico" },
  { id: "legacy", label: "Modelo não comutativo" },
];

export function ModeTabs({ activeMode, onChange }) {
  return (
    <nav className="mode-tabs" aria-label="Modos do simulador">
      {MODES.map((mode) => (
        <button
          key={mode.id}
          type="button"
          aria-pressed={activeMode === mode.id}
          className={`mode-tab ${activeMode === mode.id ? "active" : ""}`}
          onClick={() => onChange(mode.id)}
        >
          {mode.label}
        </button>
      ))}
    </nav>
  );
}

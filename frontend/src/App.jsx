import { useEffect, useMemo, useState } from "react";
import { AppHeader } from "./components/AppHeader";
import { LegacyNcOrbitPlot } from "./components/LegacyNcOrbitPlot";
import { LegacyNcParameterPanel } from "./components/LegacyNcParameterPanel";
import { LegacyNcPotentialPlot } from "./components/LegacyNcPotentialPlot";
import { ModeTabs } from "./components/ModeTabs";
import { OrbitPlot } from "./components/OrbitPlot";
import { ParameterPanel } from "./components/ParameterPanel";
import { PotentialPlot } from "./components/PotentialPlot";
import { SimulationLayout } from "./components/SimulationLayout";
import { useLegacyNcSimulation } from "./hooks/useLegacyNcSimulation";
import {
  COMPACT_LANDSCAPE_QUERY,
  LANDSCAPE_QUERY,
  NARROW_VIEWPORT_QUERY,
  STACKED_PLOTS_QUERY,
  useMediaQuery,
} from "./hooks/useMediaQuery";
import { useSchwarzschildSimulation } from "./hooks/useSchwarzschildSimulation";

export default function App() {
  const [activeMode, setActiveMode] = useState("classic");
  const [panelOverrides, setPanelOverrides] = useState({
    classic: null,
    legacy: null,
  });
  const [advancedSections, setAdvancedSections] = useState({
    classic: false,
    legacy: false,
  });
  const isNarrowViewport = useMediaQuery(NARROW_VIEWPORT_QUERY);
  const isCompactLandscape = useMediaQuery(COMPACT_LANDSCAPE_QUERY);
  const plotsStackedByViewport = useMediaQuery(STACKED_PLOTS_QUERY);
  const isLandscape = useMediaQuery(LANDSCAPE_QUERY);
  const isMobileLayout = isNarrowViewport || isCompactLandscape;
  const plotsStacked = plotsStackedByViewport || isCompactLandscape;
  const classicPanelCollapsed = panelOverrides.classic ?? isMobileLayout;
  const legacyPanelCollapsed = panelOverrides.legacy ?? isMobileLayout;
  const schwarzschild = useSchwarzschildSimulation();
  const legacy = useLegacyNcSimulation();

  const toggleParameterPanel = (mode) => {
    setPanelOverrides((current) => ({
      ...current,
      [mode]: !(current[mode] ?? isMobileLayout),
    }));
  };

  const toggleAdvancedParameters = (mode) => {
    setAdvancedSections((current) => ({
      ...current,
      [mode]: !current[mode],
    }));
  };

  useEffect(() => {
    document.body.classList.add("dark-mode");
    return () => document.body.classList.remove("dark-mode");
  }, []);

  const plotTheme = useMemo(() => {
    return {
      paper: "#0f172a",
      plot: "#0b1120",
      grid: "#1e293b",
      text: "#e5e7eb",
      accent: "#38bdf8",
      horizonFill: "rgba(56,189,248,0.12)",
    };
  }, []);

  const baseLayout = useMemo(
    () => ({
      paper_bgcolor: plotTheme.paper,
      plot_bgcolor: plotTheme.plot,
      font: {
        family: "Roboto, sans-serif",
        color: plotTheme.text,
        ...(isMobileLayout ? { size: 11 } : {}),
      },
      ...(isMobileLayout
        ? {
            autosize: true,
            margin: { l: 44, r: 8, t: 44, b: 44 },
          }
        : {
            height: 440,
            margin: { l: 48, r: 14, t: 46, b: 42 },
          }),
      colorway: [plotTheme.accent, "#4f8cc9", "#10b981"],
    }),
    [isMobileLayout, plotTheme],
  );

  const axisBase = useMemo(
    () => ({
      gridcolor: plotTheme.grid,
      zerolinecolor: plotTheme.grid,
      linecolor: plotTheme.grid,
      tickfont: { color: plotTheme.text, ...(isMobileLayout ? { size: 10 } : {}) },
      titlefont: { color: plotTheme.text, ...(isMobileLayout ? { size: 11 } : {}) },
      automargin: true,
    }),
    [isMobileLayout, plotTheme],
  );

  return (
    <div
      className={`page ${isMobileLayout ? "is-mobile-layout" : ""}`}
      data-mobile-layout={isMobileLayout ? "true" : "false"}
      data-orientation={isLandscape ? "landscape" : "portrait"}
    >
      <AppHeader />
      <ModeTabs activeMode={activeMode} onChange={setActiveMode} />

      {activeMode === "classic" ? (
        <SimulationLayout
          modeId="classic"
          plotsStacked={plotsStacked}
          title="Schwarzschild clássico"
          description="Geodésicas e potencial efetivo no espaço-tempo de Schwarzschild."
          parameters={
            <ParameterPanel
              collapsed={classicPanelCollapsed}
              onToggleCollapsed={() => toggleParameterPanel("classic")}
              advancedExpanded={advancedSections.classic}
              onToggleAdvanced={() => toggleAdvancedParameters("classic")}
              draftParams={schwarzschild.draftParams}
              setNum={schwarzschild.setNum}
              setStr={schwarzschild.setStr}
              useEnergyParam={schwarzschild.useEnergyParam}
              setUseEnergyParam={schwarzschild.setUseEnergyParam}
              draftUseEnergyParamForMassive={schwarzschild.draftUseEnergyParamForMassive}
              autoRange={schwarzschild.autoRange}
              setAutoRange={schwarzschild.setAutoRange}
              draftRMinUsed={schwarzschild.draftRMinUsed}
              draftRMaxUsed={schwarzschild.draftRMaxUsed}
              appliedSimulation={schwarzschild.appliedSimulation}
              hasPendingChanges={schwarzschild.hasPendingChanges}
              orbitLoading={schwarzschild.orbitLoading}
              potentialLoading={schwarzschild.potentialLoading}
              runSimulation={schwarzschild.runSimulation}
              resetDefaults={schwarzschild.resetDefaults}
              orbitErr={schwarzschild.orbitErr}
              potentialErr={schwarzschild.potentialErr}
            />
          }
          potential={
            <PotentialPlot
              simulation={schwarzschild.appliedSimulation}
              resizeKey={`${classicPanelCollapsed}-${isLandscape}`}
              plotTheme={plotTheme}
              baseLayout={baseLayout}
              axisBase={axisBase}
            />
          }
          orbit={
            <OrbitPlot
              simulation={schwarzschild.appliedSimulation}
              resizeKey={`${classicPanelCollapsed}-${isLandscape}`}
              plotTheme={plotTheme}
              baseLayout={baseLayout}
              axisBase={axisBase}
            />
          }
        />
      ) : (
        <SimulationLayout
          modeId="legacy"
          plotsStacked={plotsStacked}
          title="Modelo não comutativo"
          description="Trajetórias e potencial efetivo com correções não comutativas e distribuição de massa espalhada."
          parameters={
            <LegacyNcParameterPanel
              collapsed={legacyPanelCollapsed}
              onToggleCollapsed={() => toggleParameterPanel("legacy")}
              advancedExpanded={advancedSections.legacy}
              onToggleAdvanced={() => toggleAdvancedParameters("legacy")}
              legacyParams={legacy.legacyParams}
              legacyTraj={legacy.legacyTraj}
              legacyVeff={legacy.legacyVeff}
              setLegacyNum={legacy.setLegacyNum}
              setLegacyStr={legacy.setLegacyStr}
              setLegacyBool={legacy.setLegacyBool}
              applyLegacyPreset={legacy.applyLegacyPreset}
              runLegacySimulation={legacy.runLegacySimulation}
              resetLegacyDefaults={legacy.resetLegacyDefaults}
              legacyOrbitLoading={legacy.legacyOrbitLoading}
              legacyPotentialLoading={legacy.legacyPotentialLoading}
              legacyOrbitErr={legacy.legacyOrbitErr}
              legacyPotentialErr={legacy.legacyPotentialErr}
              hasPendingChanges={legacy.legacyHasPendingChanges}
            />
          }
          potential={
            <LegacyNcPotentialPlot
              legacyVeff={legacy.legacyVeff}
              resizeKey={`${legacyPanelCollapsed}-${isLandscape}`}
              plotTheme={plotTheme}
              baseLayout={baseLayout}
              axisBase={axisBase}
            />
          }
          orbit={
            <LegacyNcOrbitPlot
              legacyTraj={legacy.legacyTraj}
              resizeKey={`${legacyPanelCollapsed}-${isLandscape}`}
              plotTheme={plotTheme}
              baseLayout={baseLayout}
              axisBase={axisBase}
            />
          }
        />
      )}
    </div>
  );
}

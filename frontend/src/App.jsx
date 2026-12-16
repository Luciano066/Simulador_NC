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
  const legacy = useLegacyNcSimulation({ autoRun: activeMode === "legacy" });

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

  // Mesma paleta do index.css: curvas em âmbar, linha de energia em dourado,
  // pontos críticos em brasa. O horizonte é um disco preto com um brilho âmbar
  // em volta, como a sombra de um buraco negro cercada pelo disco de acreção.
  const plotTheme = useMemo(() => {
    return {
      paper: "#1c1511",
      plot: "#140f0c",
      grid: "#2e231c",
      text: "#e9ddd1",
      muted: "#a8978a",
      accent: "#ffb066",
      energy: "#ffe2a6",
      marker: "#ff6b3d",
      horizonCore: "#000000",
      horizonFill: "rgba(255,158,69,0.08)",
      glowRgb: "255, 158, 69",
    };
  }, []);

  const baseLayout = useMemo(
    () => ({
      paper_bgcolor: plotTheme.paper,
      plot_bgcolor: plotTheme.plot,
      font: {
        family: "'IBM Plex Sans', system-ui, sans-serif",
        color: plotTheme.text,
        ...(isMobileLayout ? { size: 11 } : {}),
      },
      hoverlabel: {
        bgcolor: "#261d17",
        bordercolor: "#3a2d25",
        font: { family: "'IBM Plex Sans', system-ui, sans-serif", color: plotTheme.text },
      },
      modebar: { bgcolor: "rgba(0,0,0,0)", color: plotTheme.muted, activecolor: plotTheme.accent },
      ...(isMobileLayout
        ? {
            autosize: true,
            margin: { l: 44, r: 8, t: 44, b: 44 },
          }
        : {
            height: 440,
            margin: { l: 48, r: 14, t: 32, b: 42 },
          }),
      colorway: [plotTheme.accent, plotTheme.energy, plotTheme.marker],
    }),
    [isMobileLayout, plotTheme],
  );

  const axisBase = useMemo(
    () => ({
      gridcolor: plotTheme.grid,
      zerolinecolor: "#3a2d25",
      linecolor: "#3a2d25",
      tickfont: { color: plotTheme.muted, ...(isMobileLayout ? { size: 10 } : {}) },
      // O título de cada eixo herda cor e tamanho de baseLayout.font. No Plotly 3
      // ele precisa ser { text }: a forma antiga (string) e `titlefont` são ignoradas.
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
      <div className="app-bar">
        <AppHeader />
        <ModeTabs activeMode={activeMode} onChange={setActiveMode} />
      </div>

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
              loading={legacy.legacyPotentialLoading}
              resizeKey={`${legacyPanelCollapsed}-${isLandscape}`}
              plotTheme={plotTheme}
              baseLayout={baseLayout}
              axisBase={axisBase}
            />
          }
          orbit={
            <LegacyNcOrbitPlot
              legacyTraj={legacy.legacyTraj}
              loading={legacy.legacyOrbitLoading}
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

import { useCallback, useEffect, useRef } from "react";
import Plotly from "plotly.js/dist/plotly";
import Plot from "react-plotly.js";
import {
  COMPACT_PLOT_QUERY,
  ULTRA_NARROW_PLOT_QUERY,
  useMediaQuery,
} from "../hooks/useMediaQuery";
import { getPlotlyConfig, getResponsivePlotLayout } from "../utils/plot";

/**
 * Mantém um gráfico Plotly sincronizado com a largura real de seu card.
 *
 * react-plotly.js observa apenas o resize da janela. O ResizeObserver também
 * cobre mudanças internas de layout, como recolher o painel ou mudar o número
 * de colunas, sem depender de um evento global artificial.
 */
export function ResponsivePlot({
  containerClassName = "graf1 plot-card",
  onInitialized,
  onPurge,
  resizeKey,
  layout,
  config,
  style,
  ...plotProps
}) {
  const isCompact = useMediaQuery(COMPACT_PLOT_QUERY);
  const isUltraNarrow = useMediaQuery(ULTRA_NARROW_PLOT_QUERY);
  const containerRef = useRef(null);
  const graphDivRef = useRef(null);
  const resizeFrameRef = useRef(null);
  const lastObservedSizeRef = useRef(null);

  const scheduleResize = useCallback(() => {
    if (resizeFrameRef.current !== null) {
      cancelAnimationFrame(resizeFrameRef.current);
    }

    resizeFrameRef.current = requestAnimationFrame(() => {
      resizeFrameRef.current = null;
      const graphDiv = graphDivRef.current;
      if (graphDiv?.isConnected) {
        void Plotly.Plots.resize(graphDiv);
      }
    });
  }, []);

  const handleInitialized = useCallback(
    (figure, graphDiv) => {
      graphDivRef.current = graphDiv;
      scheduleResize();
      onInitialized?.(figure, graphDiv);
    },
    [onInitialized, scheduleResize],
  );

  const handlePurge = useCallback(
    (figure, graphDiv) => {
      if (graphDivRef.current === graphDiv) {
        graphDivRef.current = null;
      }
      onPurge?.(figure, graphDiv);
    },
    [onPurge],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    if (typeof ResizeObserver === "undefined") {
      scheduleResize();
      return undefined;
    }

    const observer = new ResizeObserver(([entry]) => {
      const width = Number.isFinite(entry?.contentRect?.width) ? entry.contentRect.width : null;
      const height = Number.isFinite(entry?.contentRect?.height) ? entry.contentRect.height : null;
      if (width === null && height === null) return;

      const previous = lastObservedSizeRef.current;
      const sameWidth = previous && (
        (width === null && previous.width === null) ||
        (width !== null && previous.width !== null && Math.abs(width - previous.width) < 0.5)
      );
      const sameHeight = previous && (
        (height === null && previous.height === null) ||
        (height !== null && previous.height !== null && Math.abs(height - previous.height) < 0.5)
      );
      if (sameWidth && sameHeight) return;

      lastObservedSizeRef.current = { width, height };
      scheduleResize();
    });

    observer.observe(container);

    return () => observer.disconnect();
  }, [scheduleResize]);

  useEffect(() => {
    scheduleResize();
  }, [isCompact, isUltraNarrow, resizeKey, scheduleResize]);

  useEffect(
    () => () => {
      if (resizeFrameRef.current !== null) {
        cancelAnimationFrame(resizeFrameRef.current);
      }
    },
    [],
  );

  return (
    <div
      ref={containerRef}
      className={containerClassName}
      data-plot-layout={isCompact ? "compact" : "desktop"}
      data-modebar-layout={isUltraNarrow ? "ultra-narrow" : isCompact ? "compact" : "desktop"}
    >
      <Plot
        {...plotProps}
        layout={getResponsivePlotLayout(layout, isCompact)}
        config={getPlotlyConfig(isCompact, config, isUltraNarrow)}
        onInitialized={handleInitialized}
        onPurge={handlePurge}
        useResizeHandler
        style={{
          ...style,
          width: "100%",
          maxWidth: "100%",
          ...(isCompact ? { height: "100%" } : {}),
        }}
      />
    </div>
  );
}

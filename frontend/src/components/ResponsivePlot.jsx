import { useCallback, useEffect, useRef } from "react";
import Plotly from "plotly.js/dist/plotly";
import Plot from "react-plotly.js";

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
  ...plotProps
}) {
  const containerRef = useRef(null);
  const graphDivRef = useRef(null);
  const resizeFrameRef = useRef(null);
  const lastObservedWidthRef = useRef(null);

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
      const width = entry?.contentRect?.width;
      if (!Number.isFinite(width) || width === lastObservedWidthRef.current) return;

      lastObservedWidthRef.current = width;
      scheduleResize();
    });

    observer.observe(container);

    return () => observer.disconnect();
  }, [scheduleResize]);

  useEffect(
    () => () => {
      if (resizeFrameRef.current !== null) {
        cancelAnimationFrame(resizeFrameRef.current);
      }
    },
    [],
  );

  return (
    <div ref={containerRef} className={containerClassName}>
      <Plot
        {...plotProps}
        onInitialized={handleInitialized}
        onPurge={handlePurge}
        useResizeHandler
        style={{ width: "100%", ...plotProps.style }}
      />
    </div>
  );
}

/* @vitest-environment jsdom */

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPACT_PLOT_QUERY, ULTRA_NARROW_PLOT_QUERY } from "../hooks/useMediaQuery";
import { MOBILE_MODEBAR_BUTTONS, ULTRA_NARROW_MODEBAR_BUTTONS } from "../utils/plot";

const plotlyMocks = vi.hoisted(() => ({
  initializerRefs: new WeakMap(),
  resize: vi.fn(),
  render: vi.fn(),
}));

vi.mock("plotly.js/dist/plotly", () => ({
  default: { Plots: { resize: plotlyMocks.resize } },
}));

vi.mock("react-plotly.js", () => ({
  default: (props) => {
    plotlyMocks.render(props);

    let initializerRef = plotlyMocks.initializerRefs.get(props.onInitialized);
    if (!initializerRef) {
      initializerRef = (node) => {
        if (node) props.onInitialized?.({}, node);
      };
      plotlyMocks.initializerRefs.set(props.onInitialized, initializerRef);
    }

    return <div data-testid="plotly-graph" ref={initializerRef} />;
  },
}));

import { ResponsivePlot } from "./ResponsivePlot";

describe("ResponsivePlot", () => {
  let observerCallback;
  let disconnect;
  let animationFrames;
  let nextFrameId;
  let cancelAnimationFrameMock;
  let mediaQueryList;
  let mediaQueryListeners;
  let ultraNarrowMediaQueryList;
  let ultraNarrowMediaQueryListeners;

  beforeEach(() => {
    observerCallback = undefined;
    disconnect = vi.fn();
    animationFrames = new Map();
    nextFrameId = 1;
    mediaQueryListeners = new Set();
    ultraNarrowMediaQueryListeners = new Set();
    plotlyMocks.initializerRefs = new WeakMap();
    plotlyMocks.resize.mockReset();
    plotlyMocks.render.mockReset();

    mediaQueryList = {
      media: COMPACT_PLOT_QUERY,
      matches: false,
      onchange: null,
      addEventListener: vi.fn((type, listener) => {
        if (type === "change") mediaQueryListeners.add(listener);
      }),
      removeEventListener: vi.fn((type, listener) => {
        if (type === "change") mediaQueryListeners.delete(listener);
      }),
      addListener: vi.fn((listener) => mediaQueryListeners.add(listener)),
      removeListener: vi.fn((listener) => mediaQueryListeners.delete(listener)),
      dispatchEvent: vi.fn(),
    };

    ultraNarrowMediaQueryList = {
      media: ULTRA_NARROW_PLOT_QUERY,
      matches: false,
      onchange: null,
      addEventListener: vi.fn((type, listener) => {
        if (type === "change") ultraNarrowMediaQueryListeners.add(listener);
      }),
      removeEventListener: vi.fn((type, listener) => {
        if (type === "change") ultraNarrowMediaQueryListeners.delete(listener);
      }),
      addListener: vi.fn((listener) => ultraNarrowMediaQueryListeners.add(listener)),
      removeListener: vi.fn((listener) => ultraNarrowMediaQueryListeners.delete(listener)),
      dispatchEvent: vi.fn(),
    };

    vi.stubGlobal(
      "matchMedia",
      vi.fn((query) => {
        if (query === COMPACT_PLOT_QUERY) return mediaQueryList;
        if (query === ULTRA_NARROW_PLOT_QUERY) return ultraNarrowMediaQueryList;
        throw new Error(`Media query inesperada: ${query}`);
      }),
    );

    class ResizeObserverMock {
      constructor(callback) {
        observerCallback = callback;
      }

      observe() {}

      disconnect() {
        disconnect();
      }
    }

    cancelAnimationFrameMock = vi.fn((frameId) => {
      animationFrames.delete(frameId);
    });

    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
    vi.stubGlobal("requestAnimationFrame", (callback) => {
      const frameId = nextFrameId;
      nextFrameId += 1;
      animationFrames.set(frameId, callback);
      return frameId;
    });
    vi.stubGlobal("cancelAnimationFrame", cancelAnimationFrameMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function flushAnimationFrames() {
    const pendingFrames = [...animationFrames.values()];
    animationFrames.clear();
    pendingFrames.forEach((callback) => callback());
  }

  function setCompactViewport(matches) {
    mediaQueryList.matches = matches;
    const event = { matches, media: mediaQueryList.media };

    act(() => {
      [...mediaQueryListeners].forEach((listener) => listener(event));
    });
  }

  function setUltraNarrowViewport(matches) {
    ultraNarrowMediaQueryList.matches = matches;
    const event = { matches, media: ultraNarrowMediaQueryList.media };

    act(() => {
      [...ultraNarrowMediaQueryListeners].forEach((listener) => listener(event));
    });
  }

  it("redimensiona após mudanças reais de largura sem criar um ciclo de resize", () => {
    const { unmount } = render(<ResponsivePlot data={[]} layout={{ title: "Teste" }} />);
    const graph = screen.getByTestId("plotly-graph");

    act(() => flushAnimationFrames());
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(1);
    expect(plotlyMocks.resize).toHaveBeenLastCalledWith(graph);

    act(() => {
      observerCallback([{ contentRect: { width: 640 } }]);
      flushAnimationFrames();
    });
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(2);

    act(() => {
      observerCallback([{ contentRect: { width: 640 } }]);
      flushAnimationFrames();
    });
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(2);

    act(() => {
      observerCallback([{ contentRect: { width: 720 } }]);
      observerCallback([{ contentRect: { width: 760 } }]);
      flushAnimationFrames();
    });
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(3);

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it("repassa as props estruturais do Plotly e mantém o gráfico fluido", () => {
    const data = [{ x: [1, 2], y: [3, 4], type: "scatter", name: "Série" }];
    const layout = { title: "Teste", legend: { x: 0.98, y: 0.98 } };
    const config = { responsive: true, displaylogo: false };

    render(
      <ResponsivePlot
        data={data}
        layout={layout}
        config={config}
        style={{ height: 320 }}
      />,
    );

    expect(plotlyMocks.render).toHaveBeenCalled();
    expect(plotlyMocks.render.mock.lastCall[0]).toMatchObject({
      data,
      layout,
      config,
      useResizeHandler: true,
      style: { width: "100%", height: 320 },
      onInitialized: expect.any(Function),
      onPurge: expect.any(Function),
    });
  });

  it("redimensiona quando somente a altura muda e ignora tamanho idêntico", () => {
    render(<ResponsivePlot data={[]} layout={{ title: "Teste" }} />);
    act(() => flushAnimationFrames());

    act(() => {
      observerCallback([{ contentRect: { width: 640, height: 320 } }]);
      flushAnimationFrames();
    });
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(2);

    act(() => {
      observerCallback([{ contentRect: { width: 640, height: 360 } }]);
      flushAnimationFrames();
    });
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(3);

    act(() => {
      observerCallback([{ contentRect: { width: 640, height: 360 } }]);
      flushAnimationFrames();
    });
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(3);
  });

  it("coalesce rajadas do observer em um único resize", () => {
    render(<ResponsivePlot data={[]} layout={{ title: "Teste" }} />);
    act(() => flushAnimationFrames());

    act(() => {
      observerCallback([{ contentRect: { width: 640, height: 320 } }]);
      observerCallback([{ contentRect: { width: 641, height: 321 } }]);
      observerCallback([{ contentRect: { width: 642, height: 322 } }]);
    });

    expect(animationFrames.size).toBe(1);
    act(() => flushAnimationFrames());
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(2);
  });

  it("agenda resize quando resizeKey muda", () => {
    const { rerender } = render(
      <ResponsivePlot data={[]} layout={{ title: "Teste" }} resizeKey="aberto" />,
    );
    act(() => flushAnimationFrames());
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(1);

    rerender(<ResponsivePlot data={[]} layout={{ title: "Teste" }} resizeKey="fechado" />);
    expect(animationFrames.size).toBe(1);
    act(() => flushAnimationFrames());
    expect(plotlyMocks.resize).toHaveBeenCalledTimes(2);

    rerender(<ResponsivePlot data={[]} layout={{ title: "Teste" }} resizeKey="fechado" />);
    expect(animationFrames.size).toBe(0);
  });

  it("aplica e desfaz layout, modebar e estilo compactos conforme matchMedia", () => {
    const layout = {
      title: "Potencial efetivo",
      height: 480,
      margin: { l: 70, r: 30, t: 80, b: 60 },
      legend: { x: 0.98, y: 0.98, font: { size: 12 } },
    };
    const config = {
      displayModeBar: false,
      modeBarButtons: [["lasso2d"]],
      scrollZoom: true,
    };

    render(
      <ResponsivePlot
        data={[]}
        layout={layout}
        config={config}
        style={{ height: 360 }}
      />,
    );

    const container = screen.getByTestId("plotly-graph").parentElement;
    expect(container.getAttribute("data-plot-layout")).toBe("desktop");
    expect(plotlyMocks.render.mock.lastCall[0]).toMatchObject({
      layout,
      config: {
        displayModeBar: false,
        modeBarButtons: [["lasso2d"]],
        scrollZoom: true,
        responsive: true,
        displaylogo: false,
      },
      style: { width: "100%", maxWidth: "100%", height: 360 },
    });

    setCompactViewport(true);

    const compactProps = plotlyMocks.render.mock.lastCall[0];
    expect(container.getAttribute("data-plot-layout")).toBe("compact");
    expect(compactProps.layout).toMatchObject({
      autosize: true,
      margin: { l: 42, r: 8, t: 48, b: 40 },
      legend: {
        x: 0.98,
        y: 0.02,
        yanchor: "bottom",
        font: { size: 10 },
        itemwidth: 30,
        maxheight: 0.32,
      },
    });
    expect(compactProps.layout).not.toHaveProperty("height");
    expect(compactProps.layout).not.toHaveProperty("title");
    expect(compactProps.config).toMatchObject({
      responsive: true,
      displaylogo: false,
      displayModeBar: true,
      modeBarButtons: MOBILE_MODEBAR_BUTTONS,
      scrollZoom: true,
    });
    expect(compactProps.style).toEqual({
      width: "100%",
      maxWidth: "100%",
      height: "100%",
    });

    setCompactViewport(false);

    const desktopProps = plotlyMocks.render.mock.lastCall[0];
    expect(container.getAttribute("data-plot-layout")).toBe("desktop");
    expect(desktopProps.layout).toBe(layout);
    expect(desktopProps.config).toMatchObject({
      displayModeBar: false,
      modeBarButtons: [["lasso2d"]],
      scrollZoom: true,
      responsive: true,
      displaylogo: false,
    });
    expect(desktopProps.style).toEqual({
      width: "100%",
      maxWidth: "100%",
      height: 360,
    });
  });

  it("usa a modebar ultraestreita e agenda resize quando o zoom reduz o viewport", () => {
    render(<ResponsivePlot data={[]} layout={{ title: "Teste" }} />);
    act(() => flushAnimationFrames());

    setCompactViewport(true);
    act(() => flushAnimationFrames());
    setUltraNarrowViewport(true);

    const container = screen.getByTestId("plotly-graph").parentElement;
    const props = plotlyMocks.render.mock.lastCall[0];
    expect(container.dataset.modebarLayout).toBe("ultra-narrow");
    expect(props.config.modeBarButtons).toEqual(ULTRA_NARROW_MODEBAR_BUTTONS);
    expect(animationFrames.size).toBe(1);
  });

  it("remove listeners, desconecta observer e cancela frame pendente no cleanup", () => {
    const { unmount } = render(<ResponsivePlot data={[]} layout={{ title: "Teste" }} />);
    const subscribedListener = mediaQueryList.addEventListener.mock.calls[0][1];
    const ultraNarrowListener = ultraNarrowMediaQueryList.addEventListener.mock.calls[0][1];
    const pendingFrameId = [...animationFrames.keys()][0];

    expect(mediaQueryListeners.has(subscribedListener)).toBe(true);
    expect(ultraNarrowMediaQueryListeners.has(ultraNarrowListener)).toBe(true);
    expect(animationFrames.size).toBe(1);
    cancelAnimationFrameMock.mockClear();

    unmount();

    expect(mediaQueryList.removeEventListener).toHaveBeenCalledWith(
      "change",
      subscribedListener,
    );
    expect(mediaQueryListeners.size).toBe(0);
    expect(ultraNarrowMediaQueryList.removeEventListener).toHaveBeenCalledWith(
      "change",
      ultraNarrowListener,
    );
    expect(ultraNarrowMediaQueryListeners.size).toBe(0);
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(cancelAnimationFrameMock).toHaveBeenCalledWith(pendingFrameId);
    expect(animationFrames.size).toBe(0);
  });
});

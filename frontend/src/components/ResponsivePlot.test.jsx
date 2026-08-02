/* @vitest-environment jsdom */

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const plotlyMocks = vi.hoisted(() => ({
  resize: vi.fn(),
  render: vi.fn(),
}));

vi.mock("plotly.js/dist/plotly", () => ({
  default: { Plots: { resize: plotlyMocks.resize } },
}));

vi.mock("react-plotly.js", () => ({
  default: (props) => {
    plotlyMocks.render(props);
    return (
      <div
        data-testid="plotly-graph"
        ref={(node) => {
          if (node) props.onInitialized?.({}, node);
        }}
      />
    );
  },
}));

import { ResponsivePlot } from "./ResponsivePlot";

describe("ResponsivePlot", () => {
  let observerCallback;
  let disconnect;
  let animationFrames;
  let nextFrameId;

  beforeEach(() => {
    observerCallback = undefined;
    disconnect = vi.fn();
    animationFrames = new Map();
    nextFrameId = 1;
    plotlyMocks.resize.mockReset();
    plotlyMocks.render.mockReset();

    class ResizeObserverMock {
      constructor(callback) {
        observerCallback = callback;
      }

      observe() {}

      disconnect() {
        disconnect();
      }
    }

    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
    vi.stubGlobal("requestAnimationFrame", (callback) => {
      const frameId = nextFrameId;
      nextFrameId += 1;
      animationFrames.set(frameId, callback);
      return frameId;
    });
    vi.stubGlobal("cancelAnimationFrame", (frameId) => {
      animationFrames.delete(frameId);
    });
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
});

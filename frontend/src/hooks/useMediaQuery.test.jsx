/* @vitest-environment jsdom */

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LANDSCAPE_QUERY, NARROW_VIEWPORT_QUERY, useMediaQuery } from "./useMediaQuery";

function createMatchMediaController({ initialMatches = {}, legacy = false } = {}) {
  const records = new Map();

  const matchMedia = vi.fn((query) => {
    if (records.has(query)) return records.get(query).mediaQueryList;

    let matches = Boolean(initialMatches[query]);
    const listeners = new Set();
    const legacyListeners = new Set();
    const mediaQueryList = {
      media: query,
      onchange: null,
      get matches() {
        return matches;
      },
    };

    if (legacy) {
      mediaQueryList.addListener = vi.fn((listener) => legacyListeners.add(listener));
      mediaQueryList.removeListener = vi.fn((listener) => legacyListeners.delete(listener));
    } else {
      mediaQueryList.addEventListener = vi.fn((type, listener) => {
        if (type === "change") listeners.add(listener);
      });
      mediaQueryList.removeEventListener = vi.fn((type, listener) => {
        if (type === "change") listeners.delete(listener);
      });
    }

    const record = {
      mediaQueryList,
      emit(nextMatches) {
        matches = nextMatches;
        const event = { matches, media: query };
        [...listeners, ...legacyListeners].forEach((listener) => listener(event));
        mediaQueryList.onchange?.(event);
      },
    };
    records.set(query, record);
    return mediaQueryList;
  });

  return {
    matchMedia,
    record(query) {
      return records.get(query);
    },
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useMediaQuery", () => {
  it("usa o fallback informado quando matchMedia nao esta disponivel", () => {
    vi.stubGlobal("matchMedia", undefined);

    const { result: enabled } = renderHook(() => useMediaQuery(NARROW_VIEWPORT_QUERY, true));
    const { result: disabled } = renderHook(() => useMediaQuery(NARROW_VIEWPORT_QUERY));

    expect(enabled.current).toBe(true);
    expect(disabled.current).toBe(false);
  });

  it("le o snapshot inicial da media query", () => {
    const controller = createMatchMediaController({
      initialMatches: { [NARROW_VIEWPORT_QUERY]: true },
    });
    vi.stubGlobal("matchMedia", controller.matchMedia);

    const { result } = renderHook(() => useMediaQuery(NARROW_VIEWPORT_QUERY));

    expect(result.current).toBe(true);
    expect(controller.matchMedia).toHaveBeenCalledOnce();
    expect(controller.matchMedia).toHaveBeenCalledWith(NARROW_VIEWPORT_QUERY);
  });

  it("atualiza o snapshot quando a largura cruza o breakpoint", () => {
    const controller = createMatchMediaController();
    vi.stubGlobal("matchMedia", controller.matchMedia);
    const { result } = renderHook(() => useMediaQuery(NARROW_VIEWPORT_QUERY));

    act(() => controller.record(NARROW_VIEWPORT_QUERY).emit(true));
    expect(result.current).toBe(true);

    act(() => controller.record(NARROW_VIEWPORT_QUERY).emit(false));
    expect(result.current).toBe(false);
  });

  it("reage a mudanca de orientacao", () => {
    const controller = createMatchMediaController();
    vi.stubGlobal("matchMedia", controller.matchMedia);
    const { result } = renderHook(() => useMediaQuery(LANDSCAPE_QUERY));

    expect(result.current).toBe(false);

    act(() => controller.record(LANDSCAPE_QUERY).emit(true));
    expect(result.current).toBe(true);

    act(() => controller.record(LANDSCAPE_QUERY).emit(false));
    expect(result.current).toBe(false);
  });

  it("remove o listener moderno ao desmontar", () => {
    const controller = createMatchMediaController();
    vi.stubGlobal("matchMedia", controller.matchMedia);
    const { unmount } = renderHook(() => useMediaQuery(NARROW_VIEWPORT_QUERY));
    const { mediaQueryList } = controller.record(NARROW_VIEWPORT_QUERY);
    const listener = mediaQueryList.addEventListener.mock.calls[0][1];

    expect(mediaQueryList.addEventListener).toHaveBeenCalledWith("change", listener);

    unmount();

    expect(mediaQueryList.removeEventListener).toHaveBeenCalledOnce();
    expect(mediaQueryList.removeEventListener).toHaveBeenCalledWith("change", listener);
  });

  it("usa addListener como fallback, limpa o listener e ignora snapshots repetidos", () => {
    const controller = createMatchMediaController({ legacy: true });
    vi.stubGlobal("matchMedia", controller.matchMedia);
    let renders = 0;
    const { result, unmount } = renderHook(() => {
      renders += 1;
      return useMediaQuery(NARROW_VIEWPORT_QUERY);
    });
    const { mediaQueryList, emit } = controller.record(NARROW_VIEWPORT_QUERY);
    const listener = mediaQueryList.addListener.mock.calls[0][0];

    expect(result.current).toBe(false);
    expect(mediaQueryList.addListener).toHaveBeenCalledWith(listener);

    act(() => emit(true));
    expect(result.current).toBe(true);
    const rendersAfterChange = renders;

    act(() => emit(true));
    expect(renders).toBe(rendersAfterChange);
    expect(controller.matchMedia).toHaveBeenCalledOnce();

    unmount();
    expect(mediaQueryList.removeListener).toHaveBeenCalledOnce();
    expect(mediaQueryList.removeListener).toHaveBeenCalledWith(listener);
  });
});

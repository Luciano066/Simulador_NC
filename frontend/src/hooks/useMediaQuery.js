import { useCallback, useMemo, useSyncExternalStore } from "react";

export const NARROW_VIEWPORT_QUERY = "(max-width: 680px)";
export const TOUCH_VIEWPORT_QUERY =
  "(max-width: 1024px) and (hover: none) and (pointer: coarse)";
// De 1000 a 1319 px os parâmetros ocupam uma coluna à esquerda (ver index.css)
// e sobra pouco espaço: os gráficos ficam um embaixo do outro.
export const STACKED_PLOTS_QUERY =
  `(max-width: 900px), (min-width: 1000px) and (max-width: 1319px), ${TOUCH_VIEWPORT_QUERY}`;
export const COMPACT_LANDSCAPE_QUERY =
  "(max-width: 1024px) and (max-height: 500px) and (orientation: landscape)";
export const LANDSCAPE_QUERY = "(orientation: landscape)";
export const COMPACT_PLOT_QUERY =
  `${NARROW_VIEWPORT_QUERY}, ${COMPACT_LANDSCAPE_QUERY}, ${TOUCH_VIEWPORT_QUERY}`;
export const ULTRA_NARROW_PLOT_QUERY = "(max-width: 260px)";

export function useMediaQuery(query, defaultValue = false) {
  const mediaQueryList = useMemo(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return null;
    }

    return window.matchMedia(query);
  }, [query]);

  const subscribe = useCallback(
    (onChange) => {
      if (!mediaQueryList) return () => {};

      if (typeof mediaQueryList.addEventListener === "function") {
        mediaQueryList.addEventListener("change", onChange);
        return () => mediaQueryList.removeEventListener("change", onChange);
      }

      mediaQueryList.addListener?.(onChange);
      return () => mediaQueryList.removeListener?.(onChange);
    },
    [mediaQueryList],
  );

  const getSnapshot = useCallback(
    () => mediaQueryList?.matches ?? defaultValue,
    [defaultValue, mediaQueryList],
  );
  const getServerSnapshot = useCallback(() => defaultValue, [defaultValue]);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

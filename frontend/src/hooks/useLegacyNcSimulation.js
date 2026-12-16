import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveApiBaseUrl } from "../api/client";
import { simulateOrbitNCLegacy } from "../api/simulate_nc_legacy";
import { fetchVeffNCLegacy } from "../api/veff_nc_legacy";
import { toFriendlyErrorMessage } from "../utils/errors";

const API_BASE_URL = resolveApiBaseUrl();

const PRESETS = {
  massive: {
    metric: "nc-legacy",
    particle: "massive",
    theta: 0.05,
    L: 1.0,
    E: 0.1,
    b: 5.0,
    auto_rst: true,
    rst: 12.0,
    norbit: 50.0,
    capture_radius: 2.0,
    n: 5000,
    r_min: 0.05,
    n_veff: 5000,
  },
  photon: {
    metric: "nc-legacy",
    particle: "photon",
    theta: 0.05,
    L: 1.0,
    E: 0.1,
    b: 5.0,
    auto_rst: true,
    rst: 50.0,
    norbit: 50.0,
    capture_radius: 2.0,
    n: 2000,
    r_min: 0.05,
    n_veff: 5000,
  },
};

const EMPTY_ERRORS = Object.freeze({ orbit: "", potential: "" });
const IDLE_LOADING = Object.freeze({ orbit: false, potential: false });

function minMax(values) {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: null, max: null };
  return { min, max };
}

function logLegacyResponse(label, response) {
  const r = response?.r ?? [];
  const V = response?.V_eff ?? [];
  const { min, max } = minMax(V);
  console.info(`SI-NC nc-legado ${label}`, {
    mode: response?.meta?.mode ?? "nc-legado",
    first_r: r.length ? r[0] : null,
    last_r: r.length ? r[r.length - 1] : null,
    min_V: min,
    max_V: max,
    E: response?.meta?.energy_level ?? response?.meta?.E ?? null,
    points: r.length,
  });
}

function valuesClose(a, b) {
  if (typeof a === "string" || typeof b === "string") return a === b;
  const av = Number(a);
  const bv = Number(b);
  if (!Number.isFinite(av) || !Number.isFinite(bv)) return false;
  return Math.abs(av - bv) <= 1.0e-9 * Math.max(1.0, Math.abs(av), Math.abs(bv));
}

function legacyMetaMatchesParams(meta, params) {
  if (!meta) return false;
  return (
    meta.metric === params.metric &&
    meta.particle === params.particle &&
    valuesClose(meta.theta, params.theta) &&
    valuesClose(meta.L, params.L) &&
    valuesClose(meta.E, params.E) &&
    valuesClose(meta.b, params.b)
  );
}

function finiteMax(values) {
  let max = -Infinity;
  for (const value of values ?? []) {
    if (Number.isFinite(value) && value > max) max = value;
  }
  return Number.isFinite(max) ? max : null;
}

function potentialRangeFromOrbit(params, orbit) {
  const candidate = legacyMetaMatchesParams(orbit?.meta, params) ? orbit : null;
  const rMaxOrbit = Number.isFinite(candidate?.meta?.r_max_orbit)
    ? candidate.meta.r_max_orbit
    : finiteMax(candidate?.r);
  if (Number.isFinite(rMaxOrbit) && rMaxOrbit > params.r_min) {
    return { r_max: rMaxOrbit };
  }
  return {};
}

function legacyPayload(params, extra = {}) {
  const payload = {
    metric: params.metric,
    particle: params.particle,
    theta: params.theta,
    L: params.L,
    E: params.E,
    b: params.b,
    ...extra,
  };
  if (!params.auto_rst) {
    payload.rst = params.rst;
  }
  return payload;
}

function validateLegacyParams(params) {
  let commonError = "";

  if (!Number.isFinite(params.theta) || params.theta <= 0) {
    commonError = "Theta inválido. Use theta > 0.";
  } else if (!Number.isFinite(params.L) || params.L <= 0) {
    commonError = "Momento angular inválido. Use L > 0.";
  } else if (!Number.isFinite(params.b) || params.b <= 0) {
    commonError = "Parâmetro de impacto inválido. Use b > 0.";
  } else if (!params.auto_rst && (!Number.isFinite(params.rst) || params.rst <= 0)) {
    commonError = "rst inválido. Use rst > 0 ou ative rst automático.";
  }

  if (commonError) return { orbit: commonError, potential: commonError };

  let orbit = "";
  let potential = "";

  if (!Number.isFinite(params.E)) {
    orbit = "Energia inválida.";
  } else if (!Number.isFinite(params.norbit) || params.norbit <= 0) {
    orbit = "norbit inválido. Use norbit > 0.";
  } else if (!Number.isFinite(params.capture_radius) || params.capture_radius <= 0) {
    orbit = "Raio de captura inválido. Use capture_radius > 0.";
  } else if (!Number.isInteger(params.n) || params.n < 100) {
    orbit = "Número de pontos da órbita inválido. Use um inteiro n >= 100.";
  }

  if (!Number.isFinite(params.r_min) || params.r_min <= 0) {
    potential = "r_min inválido. Use r_min > 0.";
  } else if (!Number.isInteger(params.n_veff) || params.n_veff < 10) {
    potential = "Número de pontos do potencial inválido. Use um inteiro n_veff >= 10.";
  }

  return { orbit, potential };
}

function isValidLegacyOrbit(result) {
  const arrays = [result?.phi, result?.r, result?.V_eff, result?.x, result?.y];
  if (!arrays.every(Array.isArray) || typeof result?.meta !== "object" || result.meta === null) return false;
  const length = result.x.length;
  if (length === 0 || arrays.some((values) => values.length !== length)) return false;
  return Array.from({ length }, (_, index) => index).every((index) =>
    result.r[index] > 0 && arrays.every((values) => Number.isFinite(values[index])),
  );
}

function isValidLegacyPotential(result) {
  if (!Array.isArray(result?.r) || !Array.isArray(result?.V_eff) || typeof result?.meta !== "object" || result.meta === null) {
    return false;
  }
  if (result.r.length === 0 || result.r.length !== result.V_eff.length) return false;
  return result.r.every((radius, index) => radius > 0 && Number.isFinite(radius) && Number.isFinite(result.V_eff[index]));
}

function sameLegacyParams(left, right) {
  return Object.keys(PRESETS.massive).every((key) => Object.is(left[key], right[key]));
}

/**
 * Estado e execução da simulação NC.
 *
 * `autoRun` controla a simulação inicial: ela só dispara (uma única vez) quando
 * `autoRun` fica verdadeiro. O App passa `autoRun` apenas com a aba NC aberta,
 * para não baixar órbita e potencial NC de quem só usa o modo clássico.
 */
export function useLegacyNcSimulation({ autoRun = true } = {}) {
  const [legacyParams, setLegacyParams] = useState(() => ({ ...PRESETS.massive }));
  const [legacyResults, setLegacyResults] = useState({ trajectory: null, potential: null });
  const [appliedLegacyParams, setAppliedLegacyParams] = useState(null);
  const [errors, setErrors] = useState(EMPTY_ERRORS);
  const [loading, setLoading] = useState(IDLE_LOADING);
  const latestGenerationRef = useRef(0);
  const initialRunStartedRef = useRef(false);

  const legacyTraj = legacyResults.trajectory;
  const legacyVeff = legacyResults.potential;

  const setLegacyNum = (key) => (event) => {
    const value = event.target.value;
    setLegacyParams((state) => ({ ...state, [key]: value === "" ? "" : Number(value) }));
  };
  const setLegacyStr = (key) => (event) => {
    setLegacyParams((state) => ({ ...state, [key]: event.target.value }));
  };
  const setLegacyBool = (key) => (event) => {
    setLegacyParams((state) => ({ ...state, [key]: event.target.checked }));
  };

  function applyLegacyPreset(preset) {
    setLegacyParams({ ...(PRESETS[preset] ?? PRESETS.massive) });
  }

  const runLegacySimulation = useCallback(async () => {
    const generationId = ++latestGenerationRef.current;
    const paramsSnapshot = Object.freeze({ ...legacyParams });
    const validationErrors = validateLegacyParams(paramsSnapshot);
    if (validationErrors.orbit || validationErrors.potential) {
      setErrors(validationErrors);
      setLoading(IDLE_LOADING);
      return { status: "validation-error", generationId };
    }

    setErrors(EMPTY_ERRORS);
    setLoading({ orbit: true, potential: true });

    let orbitResult = null;
    let potentialResult = null;
    let orbitError = "";
    let potentialError = "";

    const orbitPayload = legacyPayload(paramsSnapshot, {
      norbit: paramsSnapshot.norbit,
      capture_radius: paramsSnapshot.capture_radius,
      n: paramsSnapshot.n,
    });
    console.info("SI-NC nc-legado orbit payload", orbitPayload);

    try {
      const result = await simulateOrbitNCLegacy(orbitPayload);
      if (generationId !== latestGenerationRef.current) return { status: "stale", generationId };
      if (!isValidLegacyOrbit(result)) throw new Error("Resposta inválida recebida ao calcular a órbita não comutativa.");
      logLegacyResponse("orbit response", result);
      orbitResult = result;
    } catch (error) {
      if (generationId !== latestGenerationRef.current) return { status: "stale", generationId };
      console.error("SI-NC nc-legado orbit request failed", error);
      orbitError = toFriendlyErrorMessage(error, API_BASE_URL, "Falha ao calcular a órbita não comutativa.");
    }

    const potentialPayload = legacyPayload(paramsSnapshot, {
      r_min: paramsSnapshot.r_min,
      ...potentialRangeFromOrbit(paramsSnapshot, orbitResult),
      n: paramsSnapshot.n_veff,
    });
    console.info("SI-NC nc-legado potential payload", potentialPayload);

    try {
      const result = await fetchVeffNCLegacy(potentialPayload);
      if (generationId !== latestGenerationRef.current) return { status: "stale", generationId };
      if (!isValidLegacyPotential(result)) throw new Error("Resposta inválida recebida ao calcular o potencial não comutativo.");
      logLegacyResponse("potential response", result);
      potentialResult = result;
    } catch (error) {
      if (generationId !== latestGenerationRef.current) return { status: "stale", generationId };
      console.error("SI-NC nc-legado potential request failed", error);
      potentialError = toFriendlyErrorMessage(error, API_BASE_URL, "Falha ao calcular o potencial não comutativo.");
    }

    if (generationId !== latestGenerationRef.current) return { status: "stale", generationId };

    setErrors({ orbit: orbitError, potential: potentialError });
    setLoading(IDLE_LOADING);

    if (orbitResult && potentialResult) {
      setLegacyResults({ trajectory: orbitResult, potential: potentialResult });
      setAppliedLegacyParams(paramsSnapshot);
    }

    return {
      status: orbitResult && potentialResult ? "applied" : "partial-error",
      generationId,
    };
  }, [legacyParams]);

  useEffect(() => {
    if (!autoRun || initialRunStartedRef.current) return;
    initialRunStartedRef.current = true;
    queueMicrotask(() => void runLegacySimulation());
  }, [autoRun, runLegacySimulation]);

  function resetLegacyDefaults() {
    setLegacyParams({ ...PRESETS.massive });
  }

  const legacyHasPendingChanges = useMemo(
    () => !sameLegacyParams(legacyParams, appliedLegacyParams ?? PRESETS.massive),
    [appliedLegacyParams, legacyParams],
  );

  return {
    legacyParams,
    legacyTraj,
    legacyVeff,
    legacyOrbitErr: errors.orbit,
    legacyPotentialErr: errors.potential,
    legacyOrbitLoading: loading.orbit,
    legacyPotentialLoading: loading.potential,
    legacyHasPendingChanges,
    setLegacyNum,
    setLegacyStr,
    setLegacyBool,
    applyLegacyPreset,
    runLegacySimulation,
    resetLegacyDefaults,
  };
}

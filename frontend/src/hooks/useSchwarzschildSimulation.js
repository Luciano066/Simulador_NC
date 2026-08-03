import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveApiBaseUrl } from "../api/client";
import { simulateOrbit } from "../api/simulate";
import { fetchVeff } from "../api/veff";
import { toFriendlyErrorMessage } from "../utils/errors";

const API_BASE_URL = resolveApiBaseUrl();

export const DEFAULT_PARAMS = Object.freeze({
  metric: "schwarzschild",
  particle: "massive",
  M: 1.0,
  E: 1.05,
  L: 4.2,
  r0: 20.0,
  radial_sign: "in",
  turns: 6,
  n: 4000,
  r_min: 2.2,
  r_max: 50.0,
  n_veff: 2000,
});

const EMPTY_ERRORS = Object.freeze({ orbit: "", potential: "" });
const IDLE_LOADING = Object.freeze({ orbit: false, potential: false });
const ACTIVE_LOADING = Object.freeze({ orbit: true, potential: true });

function calculatePotentialStats(params) {
  if (params.particle !== "massive") return null;
  if (!Number.isFinite(params.M) || !Number.isFinite(params.L) || params.M <= 0 || params.L <= 0) return null;

  const disc = 1 - (12 * params.M * params.M) / (params.L * params.L);
  if (disc <= 0) return null;

  const sqrtDisc = Math.sqrt(disc);
  const u1 = (1 - sqrtDisc) / (6 * params.M);
  const u2 = (1 + sqrtDisc) / (6 * params.M);
  const toUeff = (u) =>
    -params.M * u + 0.5 * (params.L * params.L) * (u * u) - params.M * params.L * params.L * (u * u * u);
  const v1 = toUeff(u1);
  const v2 = toUeff(u2);

  return {
    points: [
      { r: 1 / u1, v: v1 },
      { r: 1 / u2, v: v2 },
    ],
    vmin: Math.min(v1, v2),
    vmax: Math.max(v1, v2),
    umin: Math.min(u1, u2),
  };
}

function validatePreparedSimulation(prepared) {
  const { params } = prepared;
  let commonError = "";

  if (!Number.isFinite(params.M) || params.M <= 0) {
    commonError = "Massa central invalida. Use M > 0.";
  } else if (!Number.isFinite(params.L) || params.L <= 0) {
    commonError = "Momento angular invalido. Use L > 0.";
  } else if (prepared.energyParamInvalid || !Number.isFinite(prepared.energySentToApi)) {
    commonError = "Energia invalida. Para corpos massivos, use Ebar >= -0.5.";
  } else if (prepared.energySentToApi <= 0) {
    commonError = "Energia invalida. Use E > 0.";
  }

  if (commonError) {
    return { orbit: commonError, potential: commonError };
  }

  let orbit = "";
  let potential = "";

  if (!Number.isFinite(params.r0) || params.r0 <= prepared.horizon) {
    orbit = `Raio inicial invalido. Use r0 > 2M (${prepared.horizon.toFixed(3)}).`;
  } else if (!Number.isFinite(prepared.phiMax) || prepared.phiMax <= 0) {
    orbit = "Numero de voltas invalido. Use um valor entre 1 e 20.";
  } else if (!Number.isFinite(params.n) || params.n < 100) {
    orbit = "Numero de pontos da orbita invalido. Use n >= 100.";
  }

  if (!Number.isFinite(params.n_veff) || params.n_veff < 10) {
    potential = "Numero de pontos do potencial invalido. Use n_veff >= 10.";
  } else if (
    !Number.isFinite(prepared.radialRange.rMin) ||
    !Number.isFinite(prepared.radialRange.rMax) ||
    prepared.radialRange.rMax <= prepared.radialRange.rMin
  ) {
    potential = "Intervalo de r invalido. Ajuste r_min/r_max.";
  }

  return { orbit, potential };
}

export function prepareSchwarzschildSimulation(params, { useEnergyParam, autoRange }) {
  const snapshotParams = Object.freeze({ ...params });
  const snapshotUseEnergyParam = Boolean(useEnergyParam);
  const snapshotAutoRange = Boolean(autoRange);
  const useEnergyParamForMassive = snapshotUseEnergyParam && snapshotParams.particle === "massive";
  const energyInsideSqrt = 2 * snapshotParams.E + 1;
  const energySentToApi = useEnergyParamForMassive
    ? energyInsideSqrt > 0
      ? Math.sqrt(energyInsideSqrt)
      : NaN
    : snapshotParams.E;
  const energySquared = energySentToApi * energySentToApi;
  const energyParam =
    snapshotParams.particle === "massive"
      ? useEnergyParamForMassive
        ? snapshotParams.E
        : (energySquared - 1) / 2
      : snapshotParams.L
        ? (energySentToApi / snapshotParams.L) ** 2
        : 0;
  const energyLabel = snapshotParams.particle === "massive" ? "Ebar" : "k";
  const phiMax = 2 * Math.PI * Math.max(1, Math.min(20, snapshotParams.turns));
  const horizon = 2 * snapshotParams.M;
  const photonSphere = 3 * snapshotParams.M;
  const b = energySentToApi !== 0 ? snapshotParams.L / energySentToApi : Infinity;
  const bcrit = 3 * Math.sqrt(3) * snapshotParams.M;
  const potentialStats = calculatePotentialStats(snapshotParams);
  const critPoints = potentialStats?.points ?? [];
  const automaticRMin = Math.max(2.05 * snapshotParams.M, 2.05);
  let automaticRMax = 30 * snapshotParams.M;

  if (snapshotParams.particle === "massive" && potentialStats?.umin) {
    automaticRMax = 2 / potentialStats.umin;
  }

  const radialRange = Object.freeze({
    rMin: snapshotAutoRange ? automaticRMin : snapshotParams.r_min,
    rMax: snapshotAutoRange ? automaticRMax : snapshotParams.r_max,
  });
  const prepared = {
    params: snapshotParams,
    useEnergyParam: snapshotUseEnergyParam,
    autoRange: snapshotAutoRange,
    useEnergyParamForMassive,
    energySentToApi,
    energyParam,
    energyLabel,
    energyParamInvalid: useEnergyParamForMassive && snapshotParams.E < -0.5,
    phiMax,
    horizon,
    photonSphere,
    b,
    bcrit,
    radialRange,
    critPoints,
    potentialStats,
  };
  const orbitPayload = Object.freeze({
    metric: snapshotParams.metric,
    particle: snapshotParams.particle,
    M: snapshotParams.M,
    E: energySentToApi,
    L: snapshotParams.L,
    r0: snapshotParams.r0,
    radial_sign: snapshotParams.radial_sign,
    phi_max: phiMax,
    n: snapshotParams.n,
  });
  const potentialPayload = Object.freeze({
    metric: snapshotParams.metric,
    particle: snapshotParams.particle,
    M: snapshotParams.M,
    E: energySentToApi,
    L: snapshotParams.L,
    r_min: radialRange.rMin,
    r_max: radialRange.rMax,
    n: snapshotParams.n_veff,
  });
  const validationErrors = validatePreparedSimulation(prepared);

  return Object.freeze({
    ...prepared,
    orbitPayload,
    potentialPayload,
    validationErrors: Object.freeze(validationErrors),
    isValid: !validationErrors.orbit && !validationErrors.potential,
  });
}

function settleRequest(request, payload) {
  return Promise.resolve()
    .then(() => request(payload))
    .then(
      (value) => ({ ok: true, value }),
      (error) => ({ ok: false, error }),
    );
}

export function requestSimulationPair(prepared, requestOrbit = simulateOrbit, requestPotential = fetchVeff) {
  return Promise.all([
    settleRequest(requestOrbit, prepared.orbitPayload),
    settleRequest(requestPotential, prepared.potentialPayload),
  ]);
}

export function isValidOrbitResult(result) {
  return Boolean(result) && Array.isArray(result.x) && Array.isArray(result.y) && result.x.length === result.y.length;
}

export function isValidPotentialResult(result) {
  if (!result || !Array.isArray(result.r)) return false;
  const values = Array.isArray(result.U_eff) ? result.U_eff : result.V_eff2;
  return Array.isArray(values) && values.length === result.r.length;
}

export function hasSameEditableSimulation(draftParams, useEnergyParam, autoRange, appliedSimulation) {
  const appliedParams = appliedSimulation?.params ?? DEFAULT_PARAMS;
  const appliedUseEnergyParam = appliedSimulation?.useEnergyParam ?? true;
  const appliedAutoRange = appliedSimulation?.autoRange ?? true;
  const paramsMatch = Object.keys(DEFAULT_PARAMS).every((key) => Object.is(draftParams[key], appliedParams[key]));

  return paramsMatch && useEnergyParam === appliedUseEnergyParam && autoRange === appliedAutoRange;
}

function buildAppliedSimulation(prepared, orbit, potential, generationId) {
  return {
    ...prepared,
    generationId,
    orbit,
    potential,
  };
}

export function useSchwarzschildSimulation() {
  const [draftParams, setDraftParams] = useState(() => ({ ...DEFAULT_PARAMS }));
  const [appliedSimulation, setAppliedSimulation] = useState(null);
  const [errors, setErrors] = useState(EMPTY_ERRORS);
  const [loading, setLoading] = useState(IDLE_LOADING);
  const [useEnergyParam, setUseEnergyParam] = useState(true);
  const [autoRange, setAutoRange] = useState(true);
  const latestGenerationRef = useRef(0);
  const initialRunStartedRef = useRef(false);

  const setNum = (key) => (event) => {
    const value = event.target.value;
    setDraftParams((state) => ({ ...state, [key]: value === "" ? "" : Number(value) }));
  };
  const setStr = (key) => (event) => setDraftParams((state) => ({ ...state, [key]: event.target.value }));

  const draftPreview = useMemo(
    () => prepareSchwarzschildSimulation(draftParams, { useEnergyParam, autoRange }),
    [autoRange, draftParams, useEnergyParam],
  );

  const runSimulation = useCallback(async () => {
    const generationId = ++latestGenerationRef.current;
    const prepared = prepareSchwarzschildSimulation({ ...draftParams }, { useEnergyParam, autoRange });

    if (!prepared.isValid) {
      setErrors(prepared.validationErrors);
      setLoading(IDLE_LOADING);
      return { status: "validation-error", generationId };
    }

    setErrors(EMPTY_ERRORS);
    setLoading(ACTIVE_LOADING);

    const [orbitOutcome, potentialOutcome] = await requestSimulationPair(prepared);

    if (generationId !== latestGenerationRef.current) {
      return { status: "stale", generationId };
    }

    const orbitValid = orbitOutcome.ok && isValidOrbitResult(orbitOutcome.value);
    const potentialValid = potentialOutcome.ok && isValidPotentialResult(potentialOutcome.value);

    if (!orbitValid || !potentialValid) {
      setErrors({
        orbit: orbitOutcome.ok
          ? orbitValid
            ? ""
            : "Resposta invalida recebida ao calcular orbita."
          : toFriendlyErrorMessage(orbitOutcome.error, API_BASE_URL, "Falha ao calcular orbita."),
        potential: potentialOutcome.ok
          ? potentialValid
            ? ""
            : "Resposta invalida recebida ao calcular potencial."
          : toFriendlyErrorMessage(potentialOutcome.error, API_BASE_URL, "Falha ao calcular potencial."),
      });
      setLoading(IDLE_LOADING);
      return { status: "request-error", generationId };
    }

    setAppliedSimulation(buildAppliedSimulation(prepared, orbitOutcome.value, potentialOutcome.value, generationId));
    setErrors(EMPTY_ERRORS);
    setLoading(IDLE_LOADING);
    return { status: "applied", generationId };
  }, [autoRange, draftParams, useEnergyParam]);

  function resetDefaults() {
    setDraftParams({ ...DEFAULT_PARAMS });
    setUseEnergyParam(true);
    setAutoRange(true);
  }

  useEffect(() => {
    if (initialRunStartedRef.current) return;
    initialRunStartedRef.current = true;
    queueMicrotask(() => void runSimulation());
  }, [runSimulation]);

  const hasPendingChanges = !hasSameEditableSimulation(draftParams, useEnergyParam, autoRange, appliedSimulation);

  return {
    draftParams,
    setDraftParams,
    setNum,
    setStr,
    appliedSimulation,
    orbitErr: errors.orbit,
    potentialErr: errors.potential,
    orbitLoading: loading.orbit,
    potentialLoading: loading.potential,
    useEnergyParam,
    setUseEnergyParam,
    autoRange,
    setAutoRange,
    draftUseEnergyParamForMassive: draftPreview.useEnergyParamForMassive,
    draftRMinUsed: draftPreview.radialRange.rMin,
    draftRMaxUsed: draftPreview.radialRange.rMax,
    hasPendingChanges,
    runSimulation,
    resetDefaults,
  };
}

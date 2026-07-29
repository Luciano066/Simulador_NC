from collections.abc import Callable

import numpy as np
from scipy.integrate import cumulative_trapezoid, solve_ivp
from scipy.optimize import brentq

from app.core.limits import MAX_INTERNAL_SAMPLES, MAX_POINTS
from app.core.observables import (
    dveff_nc_schwarzschild_dr,
    f_schwarzschild,
    kappa_from_particle,
    nc_horizons,
    potencial_foton_nc,
    potencial_massiva_nc,
    veff_nc_schwarzschild,
)

RTOL = 1.0e-9
ATOL = 1.0e-11
LEGACY_RADICAND_RTOL = 1.0e-8
LEGACY_ROOT_DERIVATIVE_RTOL = 1.0e-8
LEGACY_ROOT_POSITION_RTOL = 1.0e-12


def legacy_radicand_tolerance(energy_level: float, potential_value: float) -> float:
    """Scale the legacy D=energy_level-V tolerance to the subtractands."""
    finite_scales = [
        abs(float(value))
        for value in (energy_level, potential_value)
        if np.isfinite(value)
    ]
    return LEGACY_RADICAND_RTOL * max(1.0, *finite_scales)


def _append_terminal_event(
    phi: np.ndarray,
    y: np.ndarray,
    event_times: list[np.ndarray],
    event_states: list[np.ndarray],
    include_event_indexes: set[int],
) -> tuple[np.ndarray, np.ndarray]:
    candidates: list[tuple[float, np.ndarray]] = []
    for index, times in enumerate(event_times):
        if index not in include_event_indexes or len(times) == 0:
            continue
        candidates.append((float(times[0]), event_states[index][0]))

    if not candidates:
        return phi, y

    event_phi, event_y = min(candidates, key=lambda item: item[0])
    if len(phi) == 0 or event_phi > float(phi[-1]) + 1.0e-12:
        phi = np.append(phi, event_phi)
        y = np.column_stack((y, event_y))

    return phi, y


def _finite_orbit(phi: np.ndarray, u: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    valid = np.isfinite(phi) & np.isfinite(u) & (u > 0.0)
    if not np.all(valid):
        first_invalid = int(np.argmax(~valid))
        phi = phi[:first_invalid]
        u = u[:first_invalid]

    return phi, 1.0 / u


def _drdphi0_from_E(M: float, E: float, L: float, r0: float, particle: str, radial_sign: str) -> float:
    """
    Initial dr/dphi consistent with E, L and r0.

    There is no real trajectory when E^2 < V_eff^2(r0).
    """
    f0 = float(f_schwarzschild(np.array([r0], dtype=np.float64), M)[0])

    if particle == "massive":
        veff2 = f0 * (1.0 + (L * L) / (r0 * r0))
    elif particle == "photon":
        veff2 = f0 * ((L * L) / (r0 * r0))
    else:
        raise ValueError("particle must be 'massive' or 'photon'")

    E2 = E * E
    inside = (r0**4 / (L**2)) * (E2 - veff2)

    if inside < 0:
        raise ValueError(
            f"Forbidden parameters at r0={r0:.6g}: E^2={E2:.6g} < V_eff^2(r0)={veff2:.6g}. "
            f"Adjust E/L or choose another r0."
        )

    mag = float(np.sqrt(inside))
    sign = -1.0 if radial_sign == "in" else 1.0
    return sign * mag


def orbit_u_phi(
    M: float,
    L: float,
    r0: float,
    E: float,
    radial_sign: str,
    phi_max: float,
    n: int,
    particle: str,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Integrate a Schwarzschild orbit using u(phi)=1/r.

    Massive: u'' + u = M/L^2 + 3 M u^2
    Photon:  u'' + u = 3 M u^2
    """
    if M <= 0:
        raise ValueError("M > 0")
    if L <= 0:
        raise ValueError("L > 0")
    if r0 <= 0:
        raise ValueError("r0 > 0")
    if phi_max <= 0:
        raise ValueError("phi_max > 0")
    if n < 10:
        raise ValueError("n >= 10")

    drdphi0 = _drdphi0_from_E(M=M, E=E, L=L, r0=r0, particle=particle, radial_sign=radial_sign)
    u0 = 1.0 / r0
    up0 = -(1.0 / (r0 * r0)) * drdphi0
    L2 = L * L
    r_capture = 2.0 * M * 1.0005
    u_floor = 1.0e-12

    def rhs(_phi: float, y: np.ndarray) -> list[float]:
        u_val, up_val = float(y[0]), float(y[1])
        if particle == "massive":
            source = (M / L2) + (3.0 * M * u_val * u_val)
        elif particle == "photon":
            source = 3.0 * M * u_val * u_val
        else:
            raise ValueError("particle must be 'massive' or 'photon'")
        return [up_val, source - u_val]

    def capture_event(_phi: float, y: np.ndarray) -> float:
        u_val = float(y[0])
        if u_val <= 0.0:
            return -1.0
        return (1.0 / u_val) - r_capture

    def escape_event(_phi: float, y: np.ndarray) -> float:
        return float(y[0]) - u_floor

    capture_event.terminal = True
    capture_event.direction = -1
    escape_event.terminal = True
    escape_event.direction = -1

    phi_eval = np.linspace(0.0, phi_max, n, dtype=np.float64)
    sol = solve_ivp(
        rhs,
        (0.0, phi_max),
        [u0, up0],
        t_eval=phi_eval,
        events=[capture_event, escape_event],
        rtol=RTOL,
        atol=ATOL,
    )

    if not sol.success and all(len(times) == 0 for times in sol.t_events):
        raise ValueError(f"Orbit integration failed: {sol.message}")

    phi, y = _append_terminal_event(sol.t, sol.y, sol.t_events, sol.y_events, include_event_indexes={0})
    return _finite_orbit(phi, y[0])


def orbit_r_phi_nc(
    M: float,
    theta: float,
    L: float,
    r0: float,
    E: float,
    radial_sign: str,
    phi_max: float,
    n: int,
    particle: str,
    r_outer_horizon: float | None = None,
    r_stop: float | None = None,
    K: float | None = None,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Integrate a noncommutative Schwarzschild orbit with u(phi)=1/r.

    The NC convention is:
      (1/2) (dr/dlambda)^2 + V_eff(r) = E
      V_eff(r) = f(r) * (K + L^2/(2 r^2))
    with K=1/2 for massive particles and K=0 for photons.
    The orbit acceleration uses dV_eff/dr from the same function plotted by
    /veff_nc, so the trajectory and potential share one physical model.
    """
    if M <= 0:
        raise ValueError("M > 0")
    if theta <= 0:
        raise ValueError("theta > 0")
    if L <= 0:
        raise ValueError("L > 0")
    if r0 <= 0:
        raise ValueError("r0 > 0")
    if phi_max <= 0:
        raise ValueError("phi_max > 0")
    if n < 10:
        raise ValueError("n >= 10")
    if r_stop is not None and r_stop <= 0:
        raise ValueError("r_stop > 0")

    kappa = kappa_from_particle(particle) if K is None else K

    veff0 = float(veff_nc_schwarzschild(np.array([r0], dtype=np.float64), M, theta, L, particle, K=kappa)[0])
    if E < veff0:
        raise ValueError(
            f"Forbidden parameters at r0={r0:.6g}: E={E:.6g} < V_eff(r0)={veff0:.6g}. "
            f"Adjust E/L or choose another r0."
        )

    sign = -1.0 if radial_sign == "in" else 1.0
    drdlambda0 = sign * np.sqrt(max(2.0 * (E - veff0), 0.0))
    u0 = 1.0 / r0
    up0 = -drdlambda0 / L

    L2 = L * L
    scale = max(M, np.sqrt(theta), 1.0)
    r_min_stop = 1.0e-7 * scale
    u_floor = 1.0e-12 / scale
    if r_outer_horizon is None:
        horizons = nc_horizons(M, theta)
        r_outer = horizons[-1] if horizons else None
    else:
        r_outer = r_outer_horizon

    capture_candidates = [value for value in (r_outer, r_stop) if value is not None]
    r_capture = max(capture_candidates) if capture_candidates else None

    def d2u_dphi2(u_val: float) -> float:
        if not np.isfinite(u_val):
            return np.nan
        if u_val == 0.0:
            return (2.0 * M * kappa) / L2
        u_radius = abs(u_val)
        r_val = 1.0 / u_radius
        dVdr = float(dveff_nc_schwarzschild_dr(np.array([r_val], dtype=np.float64), M, theta, L, particle, K=kappa)[0])
        return dVdr / (L2 * u_radius * u_radius)

    def rhs(_phi: float, y: np.ndarray) -> list[float]:
        u_val, up_val = float(y[0]), float(y[1])
        accel = d2u_dphi2(u_val)
        if not np.isfinite(accel):
            raise ValueError("NC orbit integration reached nonfinite acceleration.")
        return [up_val, accel]

    def escape_event(_phi: float, y: np.ndarray) -> float:
        return float(y[0]) - u_floor

    def origin_event(_phi: float, y: np.ndarray) -> float:
        u_val = float(y[0])
        if u_val <= 0.0:
            return -1.0
        return (1.0 / u_val) - r_min_stop

    events = [escape_event, origin_event]
    include_event_indexes: set[int] = set()
    escape_event.terminal = True
    escape_event.direction = -1
    origin_event.terminal = True
    origin_event.direction = -1

    if r_capture is not None:

        def capture_event(_phi: float, y: np.ndarray) -> float:
            u_val = float(y[0])
            if u_val <= 0.0:
                return -1.0
            return (1.0 / u_val) - r_capture

        capture_event.terminal = True
        capture_event.direction = -1
        include_event_indexes.add(len(events))
        events.append(capture_event)

    phi_eval = np.linspace(0.0, phi_max, n, dtype=np.float64)
    sol = solve_ivp(
        rhs,
        (0.0, phi_max),
        [u0, up0],
        t_eval=phi_eval,
        events=events,
        rtol=RTOL,
        atol=ATOL,
    )

    if not sol.success and all(len(times) == 0 for times in sol.t_events):
        raise ValueError(f"Orbit integration failed: {sol.message}")

    phi, y = _append_terminal_event(sol.t, sol.y, sol.t_events, sol.y_events, include_event_indexes)
    return _finite_orbit(phi, y[0])


def _legacy_massive_critical_points(L: float, theta: float) -> np.ndarray:
    quartic_coefficient = (8.0 * np.sqrt(theta) / np.pi) * L * L
    roots = np.polynomial.polynomial.polyroots(
        [1.0, -(L * L), 3.0 * L * L, -4.0 * quartic_coefficient]
    )
    real_roots = [
        float(root.real)
        for root in roots
        if abs(root.imag) <= 1.0e-10 * max(1.0, abs(root.real))
    ]
    return np.asarray(sorted(real_roots), dtype=np.float64)


def _legacy_massive_discriminant_slope(
    u: float,
    L: float,
    theta: float,
) -> tuple[float, float]:
    """
    Return D'=1-L²u+3L²u²-4(8√theta/pi)L²u³ and its term scale.
    """
    angular_momentum_sq = L * L
    nc_coefficient = 8.0 * np.sqrt(theta) / np.pi
    terms = (
        1.0,
        -angular_momentum_sq * u,
        3.0 * angular_momentum_sq * u * u,
        -4.0 * nc_coefficient * angular_momentum_sq * u**3,
    )
    return float(sum(terms)), float(sum(abs(term) for term in terms))


def _legacy_photon_profile(z: float) -> float:
    return float(-1.0 + (4.0 / np.pi) * (np.arctan(z) + (z / (1.0 + z * z))))


def _legacy_photon_discriminant_slope(
    u: float,
    theta: float,
) -> tuple[float, float]:
    """
    Return D'=-u[2F+8z/(pi(1+z²)²)-6z/√theta] and its term scale.
    """
    sqrt_theta = np.sqrt(theta)
    z = sqrt_theta * u
    terms = (
        2.0 * _legacy_photon_profile(z),
        8.0 * z / (np.pi * (1.0 + z * z) ** 2),
        -6.0 * z / sqrt_theta,
    )
    return float(-u * sum(terms)), float(abs(u) * sum(abs(term) for term in terms))


def _legacy_photon_critical_points(theta: float, u_max: float) -> np.ndarray:
    sqrt_theta = np.sqrt(theta)

    def scaled_derivative(z: float) -> float:
        profile = _legacy_photon_profile(z)
        return (2.0 * profile) + (8.0 * z / (np.pi * (1.0 + z * z) ** 2)) - (6.0 * z / sqrt_theta)

    def scaled_second_derivative(z: float) -> float:
        return (8.0 * (3.0 - z * z) / (np.pi * (1.0 + z * z) ** 3)) - (6.0 / sqrt_theta)

    if scaled_second_derivative(0.0) <= 0.0:
        return np.asarray([], dtype=np.float64)

    z_peak = float(brentq(scaled_second_derivative, 0.0, np.sqrt(3.0)))
    if scaled_derivative(z_peak) <= 0.0:
        return np.asarray([], dtype=np.float64)

    roots = [float(brentq(scaled_derivative, 0.0, z_peak))]
    z_max = sqrt_theta * u_max
    if z_max > z_peak and scaled_derivative(z_max) < 0.0:
        roots.append(float(brentq(scaled_derivative, z_peak, z_max)))
    return np.asarray([root / sqrt_theta for root in roots], dtype=np.float64)


def _legacy_classify_root(
    u_root: float,
    discriminant_at_u: Callable[[float], float],
    discriminant_slope_at_u: Callable[[float], tuple[float, float]],
    radicand_tolerance: float,
    label: str,
) -> tuple[float, float]:
    """
    Classify D=0 by D': a simple root crosses sign, while D'=0 is tangential.

    The derivative tolerance is relative to the sum of the analytic terms so
    cancellation at a genuine double root is not mistaken for a crossing.
    """
    root_value = float(discriminant_at_u(u_root))
    slope, slope_scale = discriminant_slope_at_u(u_root)
    slope_tolerance = LEGACY_ROOT_DERIVATIVE_RTOL * max(1.0, slope_scale)
    if (
        not np.isfinite(root_value)
        or not np.isfinite(slope)
        or not np.isfinite(slope_tolerance)
    ):
        raise ValueError(f"{label} could not classify a nonfinite turning point.")
    if abs(root_value) > radicand_tolerance:
        raise ValueError(f"{label} could not refine a turning point within tolerance.")
    if abs(slope) <= slope_tolerance:
        raise ValueError(
            f"{label} reached a tangential separatrix (double root); "
            "the legacy finite quadrature cannot represent it."
        )
    return slope, slope_tolerance


def _legacy_connected_component(
    u_vals: np.ndarray,
    discr: np.ndarray,
    discriminant_at_u: Callable[[float], float],
    discriminant_slope_at_u: Callable[[float], tuple[float, float]],
    critical_points: np.ndarray,
    *,
    radicand_tolerance: float,
    min_points: int,
    label: str,
) -> tuple[np.ndarray, np.ndarray, bool, bool]:
    """
    Select the connected D>=0 component containing the initial radius.

    D is the radial discriminant (energy level minus effective potential).
    A simple endpoint is refined rather than clipping D<0; a tangential root
    is rejected because its 1/sqrt(D) quadrature is divergent.
    """
    if not np.isfinite(discr[0]) or discr[0] < -radicand_tolerance:
        raise ValueError(f"{label} initial radius is outside the allowed region.")

    starts_at_turning_point = bool(abs(float(discr[0])) <= radicand_tolerance)
    if starts_at_turning_point:
        initial_slope, initial_slope_tolerance = _legacy_classify_root(
            float(u_vals[0]),
            discriminant_at_u,
            discriminant_slope_at_u,
            radicand_tolerance,
            label,
        )
        if initial_slope < -initial_slope_tolerance:
            raise ValueError(
                f"{label} has no allowed inward component from its initial turning point."
            )

    invalid_indexes = np.flatnonzero(~np.isfinite(discr) | (discr <= 0.0))
    if starts_at_turning_point:
        invalid_indexes = invalid_indexes[invalid_indexes != 0]
    u_turn: float | None = None
    if len(invalid_indexes) > 0:
        first_invalid = int(invalid_indexes[0])
        if not np.isfinite(discr[first_invalid]):
            raise ValueError(f"{label} discriminant became nonfinite before a turning point.")
        left_index = first_invalid - 1
        while left_index > 0 and discriminant_at_u(float(u_vals[left_index])) < 0.0:
            left_index -= 1
        u_turn = float(
            brentq(
                discriminant_at_u,
                float(u_vals[left_index]),
                float(u_vals[first_invalid]),
            )
        )
        turn_slope, turn_slope_tolerance = _legacy_classify_root(
            u_turn,
            discriminant_at_u,
            discriminant_slope_at_u,
            radicand_tolerance,
            label,
        )
        if turn_slope > turn_slope_tolerance:
            raise ValueError(f"{label} did not reach an allowed-to-forbidden transition.")

    search_stop = float(u_vals[-1]) if u_turn is None else u_turn
    for critical_u in critical_points:
        critical_u = float(critical_u)
        if critical_u <= u_vals[0]:
            continue
        position_tolerance = LEGACY_ROOT_POSITION_RTOL * max(1.0, abs(search_stop))
        if critical_u > search_stop + position_tolerance:
            break
        if critical_u > search_stop:
            critical_u = search_stop
        critical_discr = discriminant_at_u(critical_u)
        if not np.isfinite(critical_discr):
            raise ValueError(f"{label} could not refine its allowed radial component.")
        if abs(critical_discr) <= radicand_tolerance:
            _legacy_classify_root(
                critical_u,
                discriminant_at_u,
                discriminant_slope_at_u,
                radicand_tolerance,
                label,
            )
        if critical_discr < -radicand_tolerance:
            left_index = int(np.searchsorted(u_vals, critical_u, side="left")) - 1
            while left_index > 0 and discriminant_at_u(float(u_vals[left_index])) < 0.0:
                left_index -= 1
            left = float(u_vals[left_index])
            u_turn = float(brentq(discriminant_at_u, left, critical_u))
            turn_slope, turn_slope_tolerance = _legacy_classify_root(
                u_turn,
                discriminant_at_u,
                discriminant_slope_at_u,
                radicand_tolerance,
                label,
            )
            if turn_slope > turn_slope_tolerance:
                raise ValueError(f"{label} did not reach an allowed-to-forbidden transition.")
            break

    if u_turn is None:
        positive_discr = discr[1:] if starts_at_turning_point else discr
        return u_vals, positive_discr, False, starts_at_turning_point

    first_invalid = int(np.searchsorted(u_vals, u_turn, side="left"))
    if first_invalid < min_points:
        raise ValueError(f"{label} allowed radial window is too small to integrate.")
    first_positive = 1 if starts_at_turning_point else 0
    return (
        np.append(u_vals[:first_invalid], u_turn),
        discr[first_positive:first_invalid],
        True,
        starts_at_turning_point,
    )


def _legacy_quadrature_phi(
    u: np.ndarray,
    positive_discr: np.ndarray,
    coefficient: float,
    reached_turning_point: bool,
    starts_at_turning_point: bool,
) -> np.ndarray:
    """
    Integrate C/sqrt(D) on the selected component.

    At a simple endpoint D is linear, so the omitted half-cell has the finite
    analytic square-root contribution used by ``phi_head``/``phi_tail``.
    """
    first_integrated = 1 if starts_at_turning_point else 0
    last_integrated = -1 if reached_turning_point else len(u)
    u_integrated = u[first_integrated:last_integrated]
    if len(u_integrated) != len(positive_discr):
        raise ValueError("Legacy orbit quadrature received inconsistent arrays.")
    if np.any(~np.isfinite(positive_discr)) or np.any(positive_discr <= 0.0):
        raise ValueError("Legacy orbit reached a forbidden or nonfinite radial state.")

    integrand = coefficient / np.sqrt(positive_discr)
    if np.any(~np.isfinite(integrand)):
        raise ValueError("Legacy orbit quadrature became nonfinite.")

    phi = cumulative_trapezoid(integrand, u_integrated, initial=0.0)
    if starts_at_turning_point:
        delta_u = float(u_integrated[0] - u[0])
        phi_head = 2.0 * coefficient * delta_u / np.sqrt(float(positive_discr[0]))
        phi = np.insert(phi + phi_head, 0, 0.0)
    if reached_turning_point:
        delta_u = float(u[-1] - u_integrated[-1])
        phi_tail = 2.0 * coefficient * delta_u / np.sqrt(float(positive_discr[-1]))
        phi = np.append(phi, phi[-1] + phi_tail)
    return phi


def orbita_massiva_nc(
    L: float,
    E: float,
    rst: float,
    norbit: float,
    theta: float,
    n_points: int = 5000,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, bool]:
    """
    Legacy massive NC orbit from the old Streamlit simulator.

    This intentionally preserves the old quadrature in u=1/r instead of solving
    a second-order ODE, because this mode exists to reproduce old plots.
    """
    if L <= 0:
        raise ValueError("L > 0")
    if theta <= 0:
        raise ValueError("theta > 0")
    if rst <= 0:
        raise ValueError("rst > 0")
    if norbit <= 0:
        raise ValueError("norbit > 0")
    if n_points < 10:
        raise ValueError("n_points >= 10")

    scale = 0.5
    u_min = scale / rst
    u_max = min(0.5, (1.0 / np.sqrt(theta)) * 0.9)
    if u_max <= u_min:
        raise ValueError("Legacy massive orbit has no valid u interval. Increase rst or theta.")

    n_samples = max(10, int(n_points * max(1.0, L / 3.0)))
    if n_samples > MAX_INTERNAL_SAMPLES:
        raise ValueError(
            f"Legacy massive orbit requires {n_samples} internal samples; "
            f"maximum allowed is {MAX_INTERNAL_SAMPLES}. Reduce n or L."
        )
    u_vals = np.linspace(u_min, u_max, n_samples, dtype=np.float64)
    r_vals_full = 1.0 / u_vals
    Veff_full = potencial_massiva_nc(r_vals_full, L, theta)
    discr = E - Veff_full

    def discriminant_at_u(u_value: float) -> float:
        return float(E - potencial_massiva_nc(np.asarray([1.0 / u_value]), L, theta)[0])

    radicand_tolerance = legacy_radicand_tolerance(E, float(Veff_full[0]))
    u, positive_discr, reached_turning_point, starts_at_turning_point = _legacy_connected_component(
        u_vals,
        discr,
        discriminant_at_u,
        lambda u_value: _legacy_massive_discriminant_slope(u_value, L, theta),
        _legacy_massive_critical_points(L, theta),
        radicand_tolerance=radicand_tolerance,
        min_points=10,
        label="Legacy massive orbit",
    )
    if reached_turning_point:
        # Validate 2*N-1 before quadrature or constructing either reflected half.
        reflected_points = (2 * len(u)) - 1
        if reflected_points > MAX_POINTS:
            raise ValueError(
                f"Legacy massive orbit reflection would return {reflected_points} points; "
                f"maximum allowed is {MAX_POINTS}. Reduce n or adjust orbit parameters."
            )
    r_vals = 1.0 / u
    phi_raw = _legacy_quadrature_phi(
        u,
        positive_discr,
        L / np.sqrt(2.0),
        reached_turning_point,
        starts_at_turning_point,
    )

    if reached_turning_point:
        phi_out = phi_raw[-1] + (phi_raw[-1] - phi_raw[-2::-1])
        r_out = r_vals[-2::-1]
        phi = np.concatenate([phi_raw, phi_out])
        r = np.concatenate([r_vals, r_out])
    else:
        phi = phi_raw * 4.5
        r = r_vals

    V = potencial_massiva_nc(r, L, theta)
    valid_points = np.isfinite(phi) & np.isfinite(r) & np.isfinite(V) & (r > 0.0)
    if not np.all(valid_points):
        first_invalid = int(np.argmax(~valid_points))
        phi = phi[:first_invalid]
        r = r[:first_invalid]
        V = V[:first_invalid]

    return phi, r, V, reached_turning_point


def orbita_foton_nc(
    b: float,
    rst: float,
    theta: float,
    n_points: int = 2000,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, bool]:
    """
    Legacy NC photon orbit from the old Streamlit simulator.
    """
    if b <= 0:
        raise ValueError("b > 0")
    if theta <= 0:
        raise ValueError("theta > 0")
    if rst <= 0:
        raise ValueError("rst > 0")
    if n_points < 10:
        raise ValueError("n_points >= 10")

    u_min = 1.0 / rst
    u_max = 0.5
    if u_max <= u_min:
        raise ValueError("Legacy photon orbit has no valid u interval. Increase rst.")

    u_vals = np.linspace(u_min, u_max, n_points, dtype=np.float64)
    Veff = potencial_foton_nc(1.0 / u_vals, theta)
    discr = (1.0 / (b * b)) - Veff

    def discriminant_at_u(u_value: float) -> float:
        return float((1.0 / (b * b)) - potencial_foton_nc(np.asarray([1.0 / u_value]), theta)[0])

    energy_level = 1.0 / (b * b)
    radicand_tolerance = legacy_radicand_tolerance(energy_level, float(Veff[0]))
    u, positive_discr, reached_turning_point, starts_at_turning_point = _legacy_connected_component(
        u_vals,
        discr,
        discriminant_at_u,
        lambda u_value: _legacy_photon_discriminant_slope(u_value, theta),
        _legacy_photon_critical_points(theta, u_max),
        radicand_tolerance=radicand_tolerance,
        min_points=2,
        label="Legacy photon orbit",
    )
    if not reached_turning_point and len(u) > 1:
        adjusted_endpoint = u[-1] * 0.999
        if adjusted_endpoint <= u[-2]:
            adjusted_endpoint = u[-2] + (0.999 * (u[-1] - u[-2]))
        u = np.append(u[:-1], adjusted_endpoint)
        adjusted_discr = energy_level - potencial_foton_nc(1.0 / u, theta)
        positive_discr = adjusted_discr[1:] if starts_at_turning_point else adjusted_discr
    elif not reached_turning_point:
        u = np.array([u[0] * 0.999], dtype=np.float64)
        adjusted_discr = energy_level - potencial_foton_nc(1.0 / u, theta)
        positive_discr = adjusted_discr[1:] if starts_at_turning_point else adjusted_discr

    phi = _legacy_quadrature_phi(
        u,
        positive_discr,
        1.0,
        reached_turning_point,
        starts_at_turning_point,
    )
    r = 1.0 / u
    V = potencial_foton_nc(r, theta)
    valid_points = np.isfinite(phi) & np.isfinite(r) & np.isfinite(V) & (r > 0.0)
    if not np.all(valid_points):
        first_invalid = int(np.argmax(~valid_points))
        phi = phi[:first_invalid]
        r = r[:first_invalid]
        V = V[:first_invalid]

    return phi, r, V, reached_turning_point


def orbit_nc_maple(
    m: float,
    theta: float,
    kappa: float,
    L: float,
    u0: float,
    du0: float,
    phi_max: float,
    n: int,
    r_outer_horizon: float | None = None,
    r_stop: float | None = None,
    capture_radius: float | None = None,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Integrate the Maple/TCC approximate timelike NC equation directly in u(phi).
    """
    if m <= 0:
        raise ValueError("m > 0")
    if theta <= 0:
        raise ValueError("theta > 0")
    if kappa < 0:
        raise ValueError("kappa >= 0")
    if L <= 0:
        raise ValueError("L > 0")
    if u0 <= 0:
        raise ValueError("u0 > 0")
    if phi_max <= 0:
        raise ValueError("phi_max > 0")
    if n < 10:
        raise ValueError("n >= 10")
    if r_stop is not None and r_stop <= 0:
        raise ValueError("r_stop > 0")
    if capture_radius is not None and capture_radius <= 0:
        raise ValueError("capture_radius > 0")

    L2 = L * L
    sqrt_theta = np.sqrt(theta)
    linear_factor = 1.0 + (16.0 * m * sqrt_theta * kappa) / (np.pi * L2)
    capture_candidates = [value for value in (r_outer_horizon, capture_radius) if value is not None]
    r_capture = max(capture_candidates) if capture_candidates else None

    def rhs(_phi: float, y: np.ndarray) -> list[float]:
        u_val, up_val = float(y[0]), float(y[1])
        if not np.isfinite(u_val) or not np.isfinite(up_val):
            raise ValueError("Maple orbit integration reached nonfinite state values")
        source = (2.0 * m * kappa) / L2 + 3.0 * m * u_val * u_val
        correction = (16.0 * m * sqrt_theta * u_val * u_val * u_val) / np.pi
        return [up_val, source - correction - linear_factor * u_val]

    def nonpositive_u_event(_phi: float, y: np.ndarray) -> float:
        return float(y[0])

    def nonfinite_event(_phi: float, y: np.ndarray) -> float:
        return 1.0 if np.all(np.isfinite(y)) else 0.0

    nonpositive_u_event.terminal = True
    nonpositive_u_event.direction = -1
    nonfinite_event.terminal = True
    nonfinite_event.direction = -1

    events = [nonpositive_u_event, nonfinite_event]
    include_event_indexes: set[int] = set()

    if r_capture is not None:

        def horizon_crossing_event(_phi: float, y: np.ndarray) -> float:
            u_val = float(y[0])
            if u_val <= 0.0 or not np.isfinite(u_val):
                return -1.0
            return (1.0 / u_val) - r_capture

        horizon_crossing_event.terminal = True
        horizon_crossing_event.direction = -1
        include_event_indexes.add(len(events))
        events.append(horizon_crossing_event)

    if r_stop is not None:

        def r_stop_event(_phi: float, y: np.ndarray) -> float:
            u_val, up_val = float(y[0]), float(y[1])
            if u_val <= 0.0 or not np.isfinite(u_val) or up_val >= 0.0:
                return 1.0
            return r_stop - (1.0 / u_val)

        r_stop_event.terminal = True
        r_stop_event.direction = -1
        include_event_indexes.add(len(events))
        events.append(r_stop_event)

    phi_eval = np.linspace(0.0, phi_max, n, dtype=np.float64)
    sol = solve_ivp(
        rhs,
        (0.0, phi_max),
        [u0, du0],
        t_eval=phi_eval,
        events=events,
        rtol=RTOL,
        atol=ATOL,
    )

    if not sol.success and all(len(times) == 0 for times in sol.t_events):
        raise ValueError(f"Maple orbit integration failed: {sol.message}")

    phi, y = _append_terminal_event(sol.t, sol.y, sol.t_events, sol.y_events, include_event_indexes)
    u = y[0]
    valid = np.isfinite(phi) & np.isfinite(u) & (u > 0.0)
    if not np.all(valid):
        first_invalid = int(np.argmax(~valid))
        phi = phi[:first_invalid]
        u = u[:first_invalid]

    return phi, u, 1.0 / u

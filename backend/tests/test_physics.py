import numpy as np
import pytest

from app.core import geodesics
from app.core.config import get_cors_origins
from app.core.geodesics import orbita_massiva_nc
from app.core.limits import MAX_INTERNAL_SAMPLES
from app.core.observables import (
    critical_points_legacy,
    dveff_nc_schwarzschild_dr,
    energy_nc_maple,
    f_nc_maple,
    f_schwarzschild,
    legacy_rst_massive,
    nc_horizons,
    nc_maple_horizons,
    potencial_foton_nc,
    potencial_massiva_nc,
    veff2_schwarzschild,
    veff_nc_maple,
    veff_nc_schwarzschild,
)


def test_schwarzschild_horizon_is_2m() -> None:
    value = f_schwarzschild(np.array([2.0]), M=1.0)[0]
    assert value == pytest.approx(0.0, abs=1e-12)


def test_photon_effective_potential_has_extremum_at_3m() -> None:
    M = 1.0
    L = 2.0
    h = 1e-5
    left = veff2_schwarzschild(np.array([3.0 * M - h]), M=M, E=1.0, L=L, particle="photon")[0]
    right = veff2_schwarzschild(np.array([3.0 * M + h]), M=M, E=1.0, L=L, particle="photon")[0]

    derivative = (right - left) / (2.0 * h)

    assert derivative == pytest.approx(0.0, abs=1e-8)


def test_nc_horizon_count_depends_on_theta() -> None:
    assert len(nc_horizons(M=1.0, theta=0.05)) == 2
    assert nc_horizons(M=1.0, theta=10.0) == []


def test_nc_outer_horizon_approaches_schwarzschild_limit() -> None:
    horizons = nc_horizons(M=1.0, theta=1e-6)

    assert len(horizons) == 2
    assert horizons[-1] == pytest.approx(2.0, rel=1e-3)


def test_production_cors_requires_explicit_origins(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("CORS_ORIGINS", raising=False)

    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        get_cors_origins()


def test_production_cors_rejects_wildcard(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("CORS_ORIGINS", "https://example.com,*")

    with pytest.raises(RuntimeError, match="Wildcard"):
        get_cors_origins()


def test_development_cors_uses_local_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("APP_ENV", raising=False)
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.delenv("CORS_ORIGINS", raising=False)

    origins = get_cors_origins()

    assert "http://localhost:5173" in origins
    assert all(origin != "*" for origin in origins)


def test_maple_energy_uses_initial_u_and_du() -> None:
    m = 0.1
    theta = 0.001
    kappa = 0.5
    L = 2.0
    u0 = 1.0
    du0 = 2.09862
    r0 = 1.0 / u0

    expected = 0.5 * L * L * du0 * du0 + veff_nc_maple(
        np.array([r0]),
        m=m,
        theta=theta,
        kappa=kappa,
        L=L,
    )[0]

    assert energy_nc_maple(m=m, theta=theta, kappa=kappa, L=L, u0=u0, du0=du0) == pytest.approx(expected)


def test_maple_horizons_are_roots_of_approximate_metric() -> None:
    horizons = nc_maple_horizons(m=0.1, theta=0.001)

    assert len(horizons) == 2
    values = f_nc_maple(np.array(horizons), m=0.1, theta=0.001)
    assert values[0] == pytest.approx(0.0, abs=1e-12)
    assert values[1] == pytest.approx(0.0, abs=1e-12)


def test_maple_orbit_equation_matches_plotted_potential_derivative() -> None:
    m = 0.1
    theta = 0.001
    kappa = 0.5
    L = 2.0
    u = 1.7
    h = 1e-6

    def potential_of_u(u_value: float) -> float:
        r = np.array([1.0 / u_value])
        return float(veff_nc_maple(r, m=m, theta=theta, kappa=kappa, L=L)[0])

    numerical_dvdu = (potential_of_u(u + h) - potential_of_u(u - h)) / (2.0 * h)
    sqrt_theta = np.sqrt(theta)
    ode_acceleration = (
        (2.0 * m * kappa) / (L * L)
        + 3.0 * m * u * u
        - (16.0 * m * sqrt_theta * u * u * u) / np.pi
        - u * (1.0 + (16.0 * m * sqrt_theta * kappa) / (np.pi * L * L))
    )

    assert ode_acceleration == pytest.approx(-numerical_dvdu / (L * L), rel=1e-6, abs=1e-8)


def test_nc_complete_derivative_matches_plotted_potential() -> None:
    M = 1.0
    theta = 0.05
    L = 4.0
    r = 4.5
    h = 1e-5

    left = veff_nc_schwarzschild(np.array([r - h]), M=M, theta=theta, L=L, particle="massive")[0]
    right = veff_nc_schwarzschild(np.array([r + h]), M=M, theta=theta, L=L, particle="massive")[0]
    numerical = (right - left) / (2.0 * h)
    analytic = dveff_nc_schwarzschild_dr(np.array([r]), M=M, theta=theta, L=L, particle="massive")[0]

    assert analytic == pytest.approx(numerical, rel=1e-7, abs=1e-9)


def test_nc_tcc_potential_matches_equation_47() -> None:
    r = np.array([0.03, 0.2, 1.5])
    M = 0.09
    theta = 0.001
    L = 0.4
    K = 0.5
    sqrt_theta = np.sqrt(theta)

    mass_term = np.arctan(r / sqrt_theta) - (r * sqrt_theta) / (r * r + theta)
    metric_factor = 1.0 - (4.0 * M / (np.pi * r)) * mass_term
    expected = metric_factor * (K + (L * L) / (2.0 * r * r))

    assert veff_nc_schwarzschild(r, M=M, theta=theta, L=L, particle="massive", K=K) == pytest.approx(expected)


def test_nc_tcc_potential_changes_when_k_changes() -> None:
    r = np.linspace(0.2, 2.0, 20)
    common = {"M": 0.09, "theta": 0.001, "L": 0.4, "particle": "massive"}

    massive_like = veff_nc_schwarzschild(r, **common, K=0.5)
    light_like = veff_nc_schwarzschild(r, **common, K=0.0)

    assert not np.allclose(massive_like, light_like)


def test_legacy_massive_nc_potential_matches_old_simulator_formula() -> None:
    r = np.array([0.5, 1.0, 2.0])
    L = 1.7
    theta = 0.05
    u = 1.0 / r

    expected = -u + 0.5 * L * L * u * u - L * L * u**3 + (8.0 * np.sqrt(theta) / np.pi) * L * L * u**4

    assert potencial_massiva_nc(r, L=L, theta=theta) == pytest.approx(expected)


def test_legacy_photon_nc_potential_matches_old_simulator_formula() -> None:
    r = np.array([1.0, 2.0, 5.0])
    theta = 0.05
    sqrt_theta = np.sqrt(theta)
    u = 1.0 / r
    term = 1.0 - (4.0 / np.pi) * (np.arctan(r / sqrt_theta) - (r * sqrt_theta) / (r * r + theta))
    expected = term * u * u - 2.0 * u**3

    assert potencial_foton_nc(r, theta=theta) == pytest.approx(expected)


def test_legacy_rst_massive_uses_streamlit_table() -> None:
    assert legacy_rst_massive(0.5) == pytest.approx(10.0)
    assert legacy_rst_massive(1.0) == pytest.approx(12.0)
    assert legacy_rst_massive(3.0) == pytest.approx(70.0 / 3.0)
    assert legacy_rst_massive(10.0) == pytest.approx(100.0)


def test_legacy_critical_points_detects_old_plot_minimum() -> None:
    r = np.linspace(0.001, 12.0, 5000)
    V = potencial_massiva_nc(r, L=1.0, theta=0.05)

    points = critical_points_legacy(r, V)

    assert len(points["minima"]) >= 1
    assert points["minima"][0]["V_eff"] < 0.0


def test_legacy_massive_internal_samples_allow_exact_limit() -> None:
    phi, r, potential, turning_point_reached = orbita_massiva_nc(
        L=3.0,
        E=0.1,
        rst=12.0,
        norbit=50.0,
        theta=0.05,
        n_points=MAX_INTERNAL_SAMPLES,
    )

    assert len(phi) == MAX_INTERNAL_SAMPLES
    assert len(r) == MAX_INTERNAL_SAMPLES
    assert len(potential) == MAX_INTERNAL_SAMPLES
    assert np.all(np.isfinite(phi))
    assert np.all(np.isfinite(r))
    assert np.all(np.isfinite(potential))
    assert turning_point_reached is False


def test_legacy_massive_internal_samples_reject_first_count_above_limit(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail_if_allocated(*_args, **_kwargs):
        pytest.fail("np.linspace must not be called above the internal sample limit")

    monkeypatch.setattr("app.core.geodesics.np.linspace", fail_if_allocated)

    with pytest.raises(ValueError, match=r"requires 50001 internal samples; maximum allowed is 50000"):
        orbita_massiva_nc(L=3.00007, E=0.1, rst=12.0, norbit=50.0, theta=0.05, n_points=50_000)


def test_legacy_initial_turning_point_stops_at_second_turning_point() -> None:
    u_vals = np.linspace(0.1, 0.5, 101, dtype=np.float64)

    def discriminant(value: float) -> float:
        return (value - 0.1) * (0.3 - value)

    u, positive_discr, reached, starts = geodesics._legacy_connected_component(
        u_vals,
        np.asarray([discriminant(value) for value in u_vals]),
        discriminant,
        lambda value: (0.4 - (2.0 * value), 0.4 + (2.0 * abs(value))),
        np.asarray([], dtype=np.float64),
        radicand_tolerance=1.0e-8,
        min_points=2,
        label="Synthetic orbit",
    )
    phi = geodesics._legacy_quadrature_phi(u, positive_discr, 1.0, reached, starts)

    assert starts is True
    assert reached is True
    assert u[0] == pytest.approx(0.1)
    assert u[-1] == pytest.approx(0.3)
    assert np.count_nonzero(np.isclose(u, u[0], rtol=0.0, atol=1.0e-14)) == 1
    assert len(phi) == len(u)
    assert np.all(np.diff(phi) > 0.0)


def test_legacy_initial_turning_point_without_second_root_stays_aligned() -> None:
    u_vals = np.linspace(0.1, 0.5, 101, dtype=np.float64)
    discr = u_vals - 0.1
    u, positive_discr, reached, starts = geodesics._legacy_connected_component(
        u_vals,
        discr,
        lambda value: value - 0.1,
        lambda _value: (1.0, 1.0),
        np.asarray([], dtype=np.float64),
        radicand_tolerance=1.0e-8,
        min_points=2,
        label="Synthetic orbit",
    )
    phi = geodesics._legacy_quadrature_phi(u, positive_discr, 1.0, reached, starts)

    assert starts is True
    assert reached is False
    assert len(phi) == len(u)
    assert np.all(np.diff(phi) > 0.0)

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.core import geodesics
from app.core.limits import MAX_POINTS
from app.core.observables import potencial_foton_nc, potencial_massiva_nc
from app.main import app


client = TestClient(app)


def test_health_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_large_responses_are_gzip_compressed() -> None:
    payload = {"particle": "massive", "L": 4.2, "r_min": 2.05, "r_max": 50.0, "n": 2000}

    compressed = client.post("/veff", json=payload, headers={"Accept-Encoding": "gzip"})
    plain = client.post("/veff", json=payload, headers={"Accept-Encoding": "identity"})

    assert compressed.status_code == 200
    assert compressed.headers["content-encoding"] == "gzip"
    assert "content-encoding" not in plain.headers
    assert compressed.json() == plain.json()
    assert int(compressed.headers["content-length"]) < len(plain.content) / 2


def test_simulate_success() -> None:
    response = client.post(
        "/simulate",
        json={
            "metric": "schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "E": 1.7606816862,
            "L": 4.2,
            "r0": 20.0,
            "radial_sign": "in",
            "phi_max": 37.69911184,
            "n": 4000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert len(data["r"]) > 0
    assert data["meta"]["points_returned"] == len(data["r"])


def test_veff_success() -> None:
    response = client.post(
        "/veff",
        json={
            "metric": "schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "E": 1.7606816862,
            "L": 4.2,
            "r_min": 2.2,
            "r_max": 50.0,
            "n": 2000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert len(data["r"]) == 2000
    assert len(data["U_eff"]) == 2000


def test_veff_classical_changes_when_l_or_m_changes() -> None:
    payload = {
        "metric": "schwarzschild",
        "particle": "massive",
        "M": 1.0,
        "E": 1.7606816862,
        "L": 4.2,
        "r_min": 2.2,
        "r_max": 20.0,
        "n": 200,
    }

    base = client.post("/veff", json=payload)
    changed_l = client.post("/veff", json={**payload, "L": 5.0})
    changed_m = client.post("/veff", json={**payload, "M": 0.8})

    assert base.status_code == 200
    assert changed_l.status_code == 200
    assert changed_m.status_code == 200
    assert base.json()["U_eff"] != changed_l.json()["U_eff"]
    assert base.json()["U_eff"] != changed_m.json()["U_eff"]


def test_simulate_nc_success() -> None:
    response = client.post(
        "/simulate_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "theta": 0.05,
            "E": 0.52,
            "L": 4.0,
            "r0": 20.0,
            "radial_sign": "in",
            "phi_max": 37.69911184,
            "n": 4000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert len(data["r"]) > 0
    assert data["meta"]["points_returned"] == len(data["r"])
    assert data["meta"]["physical_model"] == "nc-tcc-eq47"
    assert data["meta"]["K"] == pytest.approx(0.5)
    assert data["meta"]["forbidden_fraction"] == pytest.approx(0.0)
    assert data["meta"]["delta_min"] >= -1.0e-8
    assert data["meta"]["trajectory_warning"] is None


def test_simulate_nc_invalid_params() -> None:
    response = client.post(
        "/simulate_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "theta": 0.05,
            "E": 0.01,
            "L": 4.0,
            "r0": 20.0,
            "radial_sign": "in",
            "phi_max": 37.69911184,
            "n": 4000,
        },
    )

    assert response.status_code == 400
    assert "Forbidden parameters at r0" in response.json()["detail"]


def test_veff_nc_success() -> None:
    response = client.post(
        "/veff_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "theta": 0.05,
            "E": 0.3,
            "L": 4.0,
            "r_min": 0.02,
            "r_max": 50.0,
            "n": 2000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert len(data["r"]) == 2000
    assert len(data["V_eff"]) == 2000
    assert data["meta"]["physical_model"] == "nc-tcc-eq47"
    assert data["meta"]["K"] == pytest.approx(0.5)
    assert data["meta"]["mass_concentration_radius"] == pytest.approx(3.0 * (0.05**0.5))
    assert data["meta"]["critical_points"] is not None


def test_veff_nc_tcc_presets_match_expected_qualitative_shapes() -> None:
    small_l = client.post(
        "/veff_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 0.09,
            "theta": 0.001,
            "K": 0.5,
            "E": 0.3,
            "L": 0.05,
            "r_min": 0.001,
            "r_max": 3.0,
            "n": 5000,
        },
    )
    large_l = client.post(
        "/veff_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 0.09,
            "theta": 0.001,
            "K": 0.5,
            "E": 0.7100083242019234,
            "L": 0.4,
            "r_min": 0.001,
            "r_max": 3.0,
            "n": 5000,
        },
    )
    light = client.post(
        "/veff_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "photon",
            "M": 0.09,
            "theta": 0.001,
            "K": 0.0,
            "E": 1.2521302276292332,
            "L": 0.6,
            "r_min": 0.001,
            "r_max": 3.0,
            "n": 5000,
        },
    )

    assert small_l.status_code == 200
    assert large_l.status_code == 200
    assert light.status_code == 200

    small_meta = small_l.json()["meta"]
    large_meta = large_l.json()["meta"]
    light_meta = light.json()["meta"]

    assert small_meta["V_min"] < 0.0
    assert len(small_meta["critical_points"]["minima"]) >= 1

    assert len(large_meta["critical_points"]["maxima"]) >= 1
    assert len(large_meta["critical_points"]["minima"]) >= 2
    assert large_meta["circular_orbit"] == "unstable"
    assert large_meta["r_at_V_max"] > large_meta["r_outer_horizon"]
    assert large_meta["r_at_V_min"] > large_meta["r_outer_horizon"]

    assert len(light_meta["critical_points"]["maxima"]) >= 1
    assert light_meta["circular_orbit"] == "unstable"
    assert light_meta["K"] == pytest.approx(0.0)


def test_veff_nc_tcc_identifies_stable_circular_energy() -> None:
    payload = {
        "metric": "nc-schwarzschild",
        "particle": "massive",
        "M": 0.09,
        "theta": 0.001,
        "K": 0.5,
        "E": 0.71,
        "L": 0.4,
        "r_min": 0.001,
        "r_max": 3.0,
        "n": 5000,
    }
    base = client.post("/veff_nc", json=payload)
    assert base.status_code == 200

    stable_energy = base.json()["meta"]["V_min"]
    stable = client.post("/veff_nc", json={**payload, "E": stable_energy})

    assert stable.status_code == 200
    assert stable.json()["meta"]["circular_orbit"] == "stable"


def test_simulate_nc_bound_orbit_keeps_all_points() -> None:
    n = 4000
    response = client.post(
        "/simulate_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "theta": 0.05,
            "E": 0.55,
            "L": 4.0,
            "r0": 20.0,
            "radial_sign": "in",
            "phi_max": 37.69911184,
            "n": n,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["meta"]["points_returned"] > 200
    assert data["meta"]["points_returned"] == len(data["r"])
    assert data["meta"]["has_horizon"] is True
    assert data["meta"]["r_outer_horizon"] is not None
    assert data["meta"]["captured"] is False


def test_veff_nc_allows_sampling_below_outer_horizon() -> None:
    response = client.post(
        "/veff_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "theta": 0.05,
            "E": 0.3,
            "L": 4.0,
            "r_min": 0.02,
            "r_max": 50.0,
            "n": 2000,
        },
    )

    assert response.status_code == 200


def test_simulate_nc_captures_when_crossing_r_stop() -> None:
    response = client.post(
        "/simulate_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "theta": 0.05,
            "E": 0.7,
            "L": 4.0,
            "r0": 20.0,
            "r_stop": 2.0,
            "radial_sign": "in",
            "phi_max": 37.69911184,
            "n": 4000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["meta"]["captured"] is True
    assert data["meta"]["stopped_at_r_stop"] is True
    assert data["meta"]["termination_reason"] == "captured"
    assert data["meta"]["r_capture"] == pytest.approx(2.0)
    assert min(data["r"]) == pytest.approx(2.0)


def test_veff_nc_complete_changes_when_l_or_theta_changes() -> None:
    payload = {
        "metric": "nc-schwarzschild",
        "particle": "massive",
        "M": 1.0,
        "theta": 0.05,
        "E": 0.3,
        "L": 4.0,
        "r_min": 2.2,
        "r_max": 8.0,
        "n": 200,
    }
    base = client.post("/veff_nc", json=payload)
    changed_l = client.post("/veff_nc", json={**payload, "L": 5.0})
    changed_theta = client.post("/veff_nc", json={**payload, "theta": 0.1})
    changed_k = client.post("/veff_nc", json={**payload, "K": 0.0})

    assert base.status_code == 200
    assert changed_l.status_code == 200
    assert changed_theta.status_code == 200
    assert changed_k.status_code == 200
    assert base.json()["V_eff"] != changed_l.json()["V_eff"]
    assert base.json()["V_eff"] != changed_theta.json()["V_eff"]
    assert base.json()["V_eff"] != changed_k.json()["V_eff"]


def test_veff_nc_and_orbit_nc_report_same_physical_model() -> None:
    potential = client.post(
        "/veff_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "theta": 0.05,
            "E": 0.3,
            "L": 4.0,
            "r_min": 2.2,
            "r_max": 8.0,
            "n": 200,
        },
    )
    orbit = client.post(
        "/simulate_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "theta": 0.05,
            "E": 0.7,
            "L": 4.0,
            "r0": 20.0,
            "r_stop": 2.0,
            "radial_sign": "in",
            "phi_max": 37.69911184,
            "n": 4000,
        },
    )

    assert potential.status_code == 200
    assert orbit.status_code == 200
    assert potential.json()["meta"]["physical_model"] == orbit.json()["meta"]["physical_model"]


def test_veff_nc_legacy_massive_success() -> None:
    response = client.post(
        "/veff_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "massive",
            "theta": 0.05,
            "L": 1.0,
            "E": 0.1,
            "b": 5.0,
            "r_min": 0.001,
            "n": 1000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert len(data["r"]) == 1000
    assert len(data["V_eff"]) == 1000
    assert data["meta"]["mode"] == "nc-legado"
    assert data["meta"]["rst"] == pytest.approx(12.0)
    assert data["meta"]["r_max"] == pytest.approx(24.0)
    assert data["meta"]["mass_concentration_radius"] == pytest.approx(3.0 * (0.05**0.5))
    assert data["meta"]["V_min"] < data["meta"]["energy_level"]


def test_simulate_nc_legacy_massive_captures_at_legacy_inner_radius() -> None:
    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "massive",
            "theta": 0.05,
            "L": 1.0,
            "E": 0.1,
            "b": 5.0,
            "norbit": 50.0,
            "capture_radius": 2.0,
            "n": 1000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["meta"]["captured"] is True
    assert data["meta"]["termination_reason"] == "captured"
    assert min(data["r"]) == pytest.approx(2.0)
    assert data["meta"]["points_returned"] == len(data["r"])
    assert data["meta"]["energy_line_convention"] == "E"
    assert data["meta"]["forbidden_fraction"] == pytest.approx(0.0)
    assert data["meta"]["delta_min"] > 0.0
    assert data["meta"]["r_min_orbit"] == pytest.approx(min(data["r"]))
    assert data["meta"]["r_max_orbit"] == pytest.approx(max(data["r"]))
    assert data["meta"]["V_min_on_orbit"] <= data["meta"]["V_max_on_orbit"]
    assert data["meta"]["warning"] is None


def test_simulate_nc_legacy_photon_uses_impact_parameter_energy_level() -> None:
    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "photon",
            "theta": 0.05,
            "L": 1.0,
            "E": 0.1,
            "b": 5.0,
            "capture_radius": 2.0,
            "n": 1000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["meta"]["energy_level"] == pytest.approx(1.0 / 25.0)
    assert data["meta"]["energy_line_convention"] == "1/b^2"
    assert data["meta"]["captured"] is True
    assert data["meta"]["points_returned"] == len(data["r"])


def test_veff_nc_legacy_changes_when_l_or_theta_changes() -> None:
    payload = {
        "metric": "nc-legacy",
        "particle": "massive",
        "theta": 0.05,
        "L": 1.0,
        "E": 0.1,
        "b": 5.0,
        "rst": 12.0,
        "r_min": 0.5,
        "r_max": 5.0,
        "n": 200,
    }
    base = client.post("/veff_nc_legacy", json=payload)
    changed_l = client.post("/veff_nc_legacy", json={**payload, "L": 2.0})
    changed_theta = client.post("/veff_nc_legacy", json={**payload, "theta": 0.1})

    assert base.status_code == 200
    assert changed_l.status_code == 200
    assert changed_theta.status_code == 200
    assert base.json()["V_eff"] != changed_l.json()["V_eff"]
    assert base.json()["V_eff"] != changed_theta.json()["V_eff"]


def test_veff_nc_legacy_energy_level_tracks_massive_energy() -> None:
    payload = {
        "metric": "nc-legacy",
        "particle": "massive",
        "theta": 0.05,
        "L": 1.0,
        "E": 0.1,
        "b": 5.0,
        "r_min": 0.05,
        "n": 200,
    }
    base = client.post("/veff_nc_legacy", json=payload)
    changed_e = client.post("/veff_nc_legacy", json={**payload, "E": 0.2})

    assert base.status_code == 200
    assert changed_e.status_code == 200
    assert base.json()["meta"]["energy_level"] == pytest.approx(0.1)
    assert changed_e.json()["meta"]["energy_level"] == pytest.approx(0.2)


def test_simulate_rejects_classically_forbidden_initial_radius() -> None:
    response = client.post(
        "/simulate",
        json={
            "metric": "schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "E": 0.9,
            "L": 4.2,
            "r0": 20.0,
            "radial_sign": "in",
            "phi_max": 37.69911184,
            "n": 4000,
        },
    )

    assert response.status_code == 400
    assert "E^2" in response.json()["detail"]


def test_rejects_excessive_response_points() -> None:
    response = client.post(
        "/veff",
        json={
            "metric": "schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "E": 1.0,
            "L": 4.2,
            "r_min": 2.2,
            "r_max": 50.0,
            "n": 50001,
        },
    )

    assert response.status_code == 422


def test_simulate_nc_maple_success() -> None:
    response = client.post(
        "/simulate_nc_maple",
        json={
            "metric": "nc-maple",
            "m": 0.1,
            "theta": 0.001,
            "kappa": 0.5,
            "L": 2.0,
            "u0": 1.0,
            "du0": 2.09862,
            "phi_max": 6.283185307179586,
            "r_stop": 3.0,
            "capture_radius": 0.1,
            "n": 1000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert len(data["r"]) > 0
    assert len(data["u"]) == len(data["r"])
    assert data["meta"]["E"] > 0
    assert data["meta"]["has_horizon"] is True
    assert data["meta"]["termination_reason"] == "phi_max"
    assert data["meta"]["points_returned"] == len(data["r"])


def test_simulate_nc_maple_captures_when_crossing_horizon() -> None:
    response = client.post(
        "/simulate_nc_maple",
        json={
            "metric": "nc-maple",
            "m": 0.1,
            "theta": 0.001,
            "kappa": 0.5,
            "L": 2.0,
            "u0": 1.0,
            "du0": 2.5,
            "phi_max": 6.283185307179586,
            "r_stop": 3.0,
            "capture_radius": 0.1,
            "n": 1000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["meta"]["captured"] is True
    assert data["meta"]["termination_reason"] == "captured"
    assert data["meta"]["points_returned"] < 1000
    assert min(data["r"]) == pytest.approx(data["meta"]["capture_radius_effective"])


def test_veff_nc_maple_success() -> None:
    response = client.post(
        "/veff_nc_maple",
        json={
            "metric": "nc-maple",
            "m": 0.1,
            "theta": 0.001,
            "kappa": 0.5,
            "L": 0.25,
            "u0": 1.0,
            "du0": 1.3,
            "r_min": 0.1,
            "r_max": 2.0,
            "n": 1000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert len(data["r"]) == 1000
    assert len(data["V_eff"]) == 1000
    assert data["meta"]["E"] > 0


def test_simulate_nc_maple_applies_r_stop_on_escape_branch() -> None:
    response = client.post(
        "/simulate_nc_maple",
        json={
            "metric": "nc-maple",
            "m": 0.1,
            "theta": 0.001,
            "kappa": 0.5,
            "L": 2.0,
            "u0": 1.0,
            "du0": -0.8,
            "phi_max": 6.283185307179586,
            "r_stop": 1.4,
            "capture_radius": 0.1,
            "n": 1000,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["meta"]["clipped_by_r_stop"] is True
    assert data["meta"]["termination_reason"] == "r_stop"
    assert max(data["r"]) == pytest.approx(1.4)


def test_simulate_nc_legacy_rejects_explosive_internal_sample_count(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail_if_allocated(*_args, **_kwargs):
        pytest.fail("np.linspace must not be called for an unsafe legacy request")

    monkeypatch.setattr(geodesics.np, "linspace", fail_if_allocated)

    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "massive",
            "theta": 0.05,
            "L": 1_000_000,
            "E": 0.1,
            "b": 5.0,
            "rst": 12.0,
            "norbit": 50.0,
            "capture_radius": 2.0,
            "n": 50_000,
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Legacy massive orbit requires 16666666666 internal samples; "
        "maximum allowed is 50000. Reduce n or L."
    )


def _legacy_reflection_energy(outbound_points: int) -> float:
    u_min = 0.5 / 20.0
    u_max = 0.5
    step = (u_max - u_min) / (MAX_POINTS - 1)
    first_invalid_index = outbound_points - 1
    u_turn = u_min + (first_invalid_index - 0.5) * step
    return float(potencial_massiva_nc(np.asarray([1.0 / u_turn]), 3.0, 1.0)[0])


def _legacy_massive_limit_payload(energy: float) -> dict:
    return {
        "metric": "nc-legacy",
        "particle": "massive",
        "theta": 1.0,
        "L": 3.0,
        "E": energy,
        "b": 5.0,
        "rst": 20.0,
        "norbit": 50.0,
        "capture_radius": 1.0,
        "n": MAX_POINTS,
    }


def test_simulate_nc_legacy_allows_largest_reflected_response() -> None:
    response = client.post(
        "/simulate_nc_legacy",
        json=_legacy_massive_limit_payload(_legacy_reflection_energy(25_000)),
    )

    assert response.status_code == 200
    data = response.json()
    assert data["meta"]["turning_point_reached"] is True
    for field in ("phi", "r", "V_eff", "x", "y"):
        assert len(data[field]) == 49_999
        assert len(data[field]) <= MAX_POINTS


def test_simulate_nc_legacy_rejects_first_oversized_reflection_before_concatenation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fail_if_concatenated(*_args, **_kwargs):
        pytest.fail("np.concatenate must not be called for an oversized reflection")

    monkeypatch.setattr(geodesics.np, "concatenate", fail_if_concatenated)
    response = client.post(
        "/simulate_nc_legacy",
        json=_legacy_massive_limit_payload(_legacy_reflection_energy(25_001)),
    )

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Legacy massive orbit reflection would return 50001 points; "
        "maximum allowed is 50000. Reduce n or adjust orbit parameters."
    )


def test_simulate_nc_legacy_allows_nonreflected_response_at_public_limit() -> None:
    payload = _legacy_massive_limit_payload(0.1)
    payload.update({"theta": 0.05, "rst": 12.0})
    response = client.post("/simulate_nc_legacy", json=payload)

    assert response.status_code == 200
    data = response.json()
    assert data["meta"]["turning_point_reached"] is False
    for field in ("phi", "r", "V_eff", "x", "y"):
        assert len(data[field]) == MAX_POINTS


@pytest.mark.parametrize(
    ("particle", "overrides"),
    [
        ("massive", {"theta": 1.0, "L": 3.0, "E": _legacy_reflection_energy(25_000), "rst": 20.0}),
        ("photon", {"theta": 0.05, "b": 5.0, "rst": 12.0}),
    ],
)
def test_simulate_nc_legacy_never_exceeds_public_point_limit(
    particle: str,
    overrides: dict,
) -> None:
    payload = _legacy_massive_limit_payload(0.1)
    payload.update({"particle": particle, **overrides})
    response = client.post("/simulate_nc_legacy", json=payload)

    assert response.status_code == 200
    data = response.json()
    assert data["meta"]["points_returned"] <= MAX_POINTS
    assert all(len(data[field]) <= MAX_POINTS for field in ("phi", "r", "V_eff", "x", "y"))


@pytest.mark.parametrize("particle", ["massive", "photon"])
def test_veff_nc_legacy_never_exceeds_public_point_limit(particle: str) -> None:
    response = client.post(
        "/veff_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": particle,
            "theta": 0.05,
            "L": 1.0,
            "E": 0.1,
            "b": 5.0,
            "rst": 12.0,
            "r_min": 0.001,
            "r_max": 12.0,
            "n": MAX_POINTS,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert len(data["r"]) == MAX_POINTS
    assert len(data["V_eff"]) == MAX_POINTS


def test_simulate_nc_legacy_massive_stops_at_interpolated_turning_point() -> None:
    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "massive",
            "theta": 1.0,
            "L": 4.0,
            "E": 0.1,
            "b": 5.0,
            "rst": 20.0,
            "norbit": 50.0,
            "capture_radius": 1.0,
            "n": 300,
        },
    )

    assert response.status_code == 200
    data = response.json()
    delta = np.asarray(data["meta"]["energy_level"]) - np.asarray(data["V_eff"])
    assert np.all(delta >= -data["meta"]["radicand_tolerance"])
    assert np.all(np.diff(data["phi"]) > 0.0)
    assert data["meta"]["forbidden_points"] == 0
    assert data["meta"]["forbidden_fraction"] == pytest.approx(0.0)
    assert data["meta"]["turning_point_reached"] is True
    assert data["meta"]["termination_reason"] == "turning_point"
    assert data["meta"]["returned"] is True
    assert data["r"][-1] == pytest.approx(data["r"][0])


def test_simulate_nc_legacy_massive_rejects_forbidden_initial_radius() -> None:
    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "massive",
            "theta": 0.05,
            "L": 1.0,
            "E": -0.1,
            "b": 5.0,
            "rst": 12.0,
            "norbit": 50.0,
            "capture_radius": 1.0,
            "n": 300,
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Legacy massive orbit initial radius is outside the allowed region."


def test_simulate_nc_legacy_massive_accepts_initial_turning_point() -> None:
    theta = 0.05
    angular_momentum = 1.0
    rst = 12.0
    energy = float(
        potencial_massiva_nc(
            np.asarray([2.0 * rst]),
            angular_momentum,
            theta,
        )[0]
    )
    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "massive",
            "theta": theta,
            "L": angular_momentum,
            "E": energy,
            "b": 5.0,
            "rst": rst,
            "norbit": 50.0,
            "capture_radius": 1.0,
            "n": 300,
        },
    )

    assert response.status_code == 200
    data = response.json()
    delta = energy - np.asarray(data["V_eff"])
    assert data["r"][0] == pytest.approx(2.0 * rst)
    assert np.all(delta >= -data["meta"]["radicand_tolerance"])
    assert np.all(np.diff(data["phi"]) > 0.0)
    assert data["meta"]["turning_point_reached"] is False
    assert data["meta"]["termination_reason"] == "u_max"


def test_simulate_nc_legacy_photon_uses_only_initial_allowed_component() -> None:
    theta = 100.0
    b = 10.0
    rst = 50.0
    n = 500
    u_full = np.linspace(1.0 / rst, 0.5, n, dtype=np.float64)
    full_delta = (1.0 / (b * b)) - potencial_foton_nc(1.0 / u_full, theta)
    assert int(np.sum(full_delta < -1.0e-8)) == 349

    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "photon",
            "theta": theta,
            "L": 1.0,
            "E": 0.1,
            "b": b,
            "rst": rst,
            "norbit": 50.0,
            "capture_radius": 1.0,
            "n": n,
        },
    )

    assert response.status_code == 200
    data = response.json()
    returned_delta = (1.0 / (b * b)) - np.asarray(data["V_eff"])
    assert len(data["r"]) < n
    assert np.all(returned_delta >= -data["meta"]["radicand_tolerance"])
    assert np.all(np.diff(data["phi"]) > 0.0)
    assert data["meta"]["forbidden_points"] == 0
    assert data["meta"]["forbidden_fraction"] == pytest.approx(0.0)
    assert data["meta"]["turning_point_reached"] is True
    assert data["meta"]["termination_reason"] == "turning_point"
    assert data["meta"]["warning"] is None


def test_simulate_nc_legacy_photon_detects_forbidden_subgrid_island() -> None:
    theta = 100.0
    b = 5.364541123592791
    rst = 50.0
    n = 100
    energy_level = 1.0 / (b * b)
    u_coarse = np.linspace(1.0 / rst, 0.5, n, dtype=np.float64)
    coarse_delta = energy_level - potencial_foton_nc(1.0 / u_coarse, theta)
    u_full_dense = np.linspace(1.0 / rst, 0.5, 10_000, dtype=np.float64)
    full_dense_delta = energy_level - potencial_foton_nc(1.0 / u_full_dense, theta)
    assert np.all(coarse_delta > 0.0)
    assert np.any(full_dense_delta < 0.0)

    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "photon",
            "theta": theta,
            "L": 1.0,
            "E": 0.1,
            "b": b,
            "rst": rst,
            "norbit": 50.0,
            "capture_radius": 1.0,
            "n": n,
        },
    )

    assert response.status_code == 200
    data = response.json()
    u_returned = 1.0 / np.asarray(data["r"])
    u_dense = np.linspace(u_returned[0], u_returned[-1], 10_000, dtype=np.float64)
    dense_delta = energy_level - potencial_foton_nc(1.0 / u_dense, theta)
    assert len(data["r"]) < n
    assert np.all(dense_delta >= -data["meta"]["radicand_tolerance"])
    assert data["meta"]["turning_point_reached"] is True
    assert data["meta"]["termination_reason"] == "turning_point"


def test_simulate_nc_legacy_massive_detects_forbidden_subgrid_island() -> None:
    theta = 1.0e-6
    angular_momentum = 4.0
    energy = 0.00015949191312834762
    rst = 20.0
    n = 100
    u_coarse = np.linspace(0.5 / rst, 0.5, n, dtype=np.float64)
    coarse_delta = energy - potencial_massiva_nc(1.0 / u_coarse, angular_momentum, theta)
    u_full_dense = np.linspace(0.5 / rst, 0.5, 10_000, dtype=np.float64)
    full_dense_delta = energy - potencial_massiva_nc(1.0 / u_full_dense, angular_momentum, theta)
    assert np.all(coarse_delta > 0.0)
    assert np.any(full_dense_delta < 0.0)

    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "massive",
            "theta": theta,
            "L": angular_momentum,
            "E": energy,
            "b": 5.0,
            "rst": rst,
            "norbit": 50.0,
            "capture_radius": 1.0,
            "n": n,
        },
    )

    assert response.status_code == 200
    data = response.json()
    u_turn = 1.0 / min(data["r"])
    u_dense = np.linspace(0.5 / rst, u_turn, 10_000, dtype=np.float64)
    dense_delta = energy - potencial_massiva_nc(1.0 / u_dense, angular_momentum, theta)
    assert np.all(dense_delta >= -data["meta"]["radicand_tolerance"])
    assert data["meta"]["turning_point_reached"] is True
    assert data["meta"]["returned"] is True
    assert data["meta"]["termination_reason"] == "turning_point"


def test_simulate_nc_legacy_does_not_infer_turning_point_from_tolerance() -> None:
    theta = 0.05
    angular_momentum = 1.0
    rst = 12.0
    initial_potential = potencial_massiva_nc(
        np.asarray([2.0 * rst]),
        angular_momentum,
        theta,
    )[0]
    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "massive",
            "theta": theta,
            "L": angular_momentum,
            "E": float(initial_potential + 5.0e-9),
            "b": 5.0,
            "rst": rst,
            "norbit": 50.0,
            "capture_radius": 1.0,
            "n": 300,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert 0.0 < data["meta"]["delta_min"] <= data["meta"]["radicand_tolerance"]
    assert data["meta"]["turning_point_reached"] is False
    assert data["meta"]["returned"] is False
    assert data["meta"]["termination_reason"] == "u_max"


def test_simulate_nc_legacy_photon_keeps_phi_monotonic_near_u_max() -> None:
    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "photon",
            "theta": 0.05,
            "L": 1.0,
            "E": 0.1,
            "b": 5.0,
            "rst": 2.001,
            "norbit": 50.0,
            "capture_radius": 1.0,
            "n": 100,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert np.all(np.diff(data["phi"]) > 0.0)
    assert data["meta"]["turning_point_reached"] is False
    assert data["meta"]["returned"] is False
    assert data["meta"]["termination_reason"] == "u_max"


def _legacy_photon_initial_turning_payload(b: float) -> dict:
    return {
        "metric": "nc-legacy",
        "particle": "photon",
        "theta": 100.0,
        "L": 1.0,
        "E": 0.1,
        "b": b,
        "rst": 2.0133846769353867,
        "norbit": 50.0,
        "capture_radius": 1.0,
        "n": 100,
    }


@pytest.mark.parametrize(
    ("potential_offset", "expected_status"),
    [
        (0.0, 200),
        (np.finfo(np.float64).eps, 200),
        (-5.0e-9, 200),
        (2.0e-8, 400),
    ],
    ids=["exact-zero", "negative-roundoff", "small-positive", "genuinely-negative"],
)
def test_simulate_nc_legacy_photon_scales_initial_delta_tolerance(
    monkeypatch: pytest.MonkeyPatch,
    potential_offset: float,
    expected_status: int,
) -> None:
    b = 4.0
    energy_level = 1.0 / (b * b)
    initial_u = 0.25

    def synthetic_potential(r: np.ndarray, _theta: float) -> np.ndarray:
        u = 1.0 / np.asarray(r, dtype=np.float64)
        return energy_level + potential_offset - (u - initial_u)

    monkeypatch.setattr(geodesics, "potencial_foton_nc", synthetic_potential)
    monkeypatch.setattr("app.api.routes.potencial_foton_nc", synthetic_potential)
    monkeypatch.setattr(
        geodesics,
        "_legacy_photon_discriminant_slope",
        lambda _u, _theta: (1.0, 1.0),
    )
    monkeypatch.setattr(
        geodesics,
        "_legacy_photon_critical_points",
        lambda _theta, _u_max: np.asarray([], dtype=np.float64),
    )
    payload = _legacy_photon_initial_turning_payload(b)
    payload.update({"theta": 0.05, "rst": 4.0})
    initial_potential = float(synthetic_potential(np.asarray([payload["rst"]]), payload["theta"])[0])
    initial_delta = energy_level - initial_potential
    assert initial_delta == pytest.approx(-potential_offset, rel=0.0, abs=1.0e-17)

    response = client.post("/simulate_nc_legacy", json=payload)

    assert response.status_code == expected_status
    if expected_status == 400:
        assert response.json()["detail"] == (
            "Legacy photon orbit initial radius is outside the allowed region."
        )
        return

    data = response.json()
    lengths = {len(data[field]) for field in ("phi", "r", "V_eff", "x", "y")}
    returned_delta = energy_level - np.asarray(data["V_eff"])
    assert lengths == {payload["n"]}
    assert all(np.all(np.isfinite(data[field])) for field in ("phi", "r", "V_eff", "x", "y"))
    assert np.all(np.asarray(data["r"]) > 0.0)
    assert np.all(returned_delta >= -data["meta"]["radicand_tolerance"])
    assert np.count_nonzero(np.asarray(data["r"]) == data["r"][0]) == 1
    assert np.all(np.diff(data["phi"]) > 0.0)
    assert data["meta"]["turning_point_reached"] is False


def test_simulate_nc_legacy_photon_roundoff_root_checks_the_inward_side() -> None:
    payload = _legacy_photon_initial_turning_payload(5.365087570045202)
    payload["rst"] = 3.0
    initial_potential = float(potencial_foton_nc(np.asarray([payload["rst"]]), payload["theta"])[0])
    assert (1.0 / (payload["b"] * payload["b"])) - initial_potential == pytest.approx(
        -6.938893903907228e-18,
        rel=0.0,
        abs=1.0e-16,
    )

    response = client.post("/simulate_nc_legacy", json=payload)

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Legacy photon orbit has no allowed inward component from its initial turning point."
    )


def _legacy_photon_separatrix_payload(b: float) -> dict:
    payload = _legacy_photon_initial_turning_payload(b)
    payload.update({"rst": 50.0, "n": 500})
    return payload


def test_simulate_nc_legacy_photon_simple_root_changes_sign_below_separatrix() -> None:
    b = 5.3645871222423986
    response = client.post(
        "/simulate_nc_legacy",
        json=_legacy_photon_separatrix_payload(b),
    )

    assert response.status_code == 200
    data = response.json()
    energy_level = 1.0 / (b * b)
    u_turn = 1.0 / data["r"][-1]
    delta_left = energy_level - potencial_foton_nc(np.asarray([1.0 / (u_turn - 1.0e-7)]), 100.0)[0]
    delta_right = energy_level - potencial_foton_nc(np.asarray([1.0 / (u_turn + 1.0e-7)]), 100.0)[0]
    returned_delta = energy_level - np.asarray(data["V_eff"])
    assert delta_left > 0.0
    assert delta_right < 0.0
    assert np.all(returned_delta >= -data["meta"]["radicand_tolerance"])
    assert all(np.all(np.isfinite(data[field])) for field in ("phi", "r", "V_eff", "x", "y"))
    assert np.all(np.diff(data["phi"]) > 0.0)
    assert data["meta"]["termination_reason"] == "turning_point"


def test_simulate_nc_legacy_photon_double_root_is_controlled_separatrix() -> None:
    b = 5.3645099307319999
    critical_u = 0.33603928480855105
    energy_level = 1.0 / (b * b)

    def delta(value: float) -> float:
        return float(
            energy_level - potencial_foton_nc(np.asarray([1.0 / value]), 100.0)[0]
        )

    assert abs(delta(critical_u)) <= 1.0e-8
    assert delta(critical_u - 1.0e-5) > 0.0
    assert delta(critical_u + 1.0e-5) > 0.0

    response = client.post(
        "/simulate_nc_legacy",
        json=_legacy_photon_separatrix_payload(b),
    )

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Legacy photon orbit reached a tangential separatrix (double root); "
        "the legacy finite quadrature cannot represent it."
    )
    assert set(response.json()).isdisjoint({"phi", "r", "V_eff", "x", "y"})


def test_simulate_nc_legacy_massive_classifies_separatrix_at_u_max() -> None:
    theta = 0.05
    angular_momentum = 5.367893205877567
    critical_potential = float(
        potencial_massiva_nc(np.asarray([2.0]), angular_momentum, theta)[0]
    )
    slope, slope_scale = geodesics._legacy_massive_discriminant_slope(
        0.5,
        angular_momentum,
        theta,
    )
    assert abs(slope) <= geodesics.LEGACY_ROOT_DERIVATIVE_RTOL * max(1.0, slope_scale)

    response = client.post(
        "/simulate_nc_legacy",
        json={
            "metric": "nc-legacy",
            "particle": "massive",
            "theta": theta,
            "L": angular_momentum,
            "E": critical_potential + 5.0e-9,
            "b": 5.0,
            "rst": 20.0,
            "norbit": 50.0,
            "capture_radius": 1.0,
            "n": 500,
        },
    )

    assert response.status_code == 400
    assert response.json()["detail"] == (
        "Legacy massive orbit reached a tangential separatrix (double root); "
        "the legacy finite quadrature cannot represent it."
    )
    assert set(response.json()).isdisjoint({"phi", "r", "V_eff", "x", "y"})


def test_simulate_nc_legacy_photon_above_separatrix_remains_finite() -> None:
    b = 5.3644327425536504
    response = client.post(
        "/simulate_nc_legacy",
        json=_legacy_photon_separatrix_payload(b),
    )

    assert response.status_code == 200
    data = response.json()
    energy_level = 1.0 / (b * b)
    returned_delta = energy_level - np.asarray(data["V_eff"])
    assert np.all(returned_delta >= -data["meta"]["radicand_tolerance"])
    assert all(np.all(np.isfinite(data[field])) for field in ("phi", "r", "V_eff", "x", "y"))
    assert np.all(np.diff(data["phi"]) > 0.0)
    assert data["meta"]["termination_reason"] == "u_max"


@pytest.mark.parametrize("nonfinite", [np.nan, np.inf], ids=["nan", "infinity"])
def test_simulate_nc_rejects_nonfinite_acceleration(
    monkeypatch: pytest.MonkeyPatch,
    nonfinite: float,
) -> None:
    def injected_derivative(r, *_args, **_kwargs):
        return np.full_like(r, nonfinite, dtype=np.float64)

    monkeypatch.setattr(geodesics, "dveff_nc_schwarzschild_dr", injected_derivative)

    response = client.post(
        "/simulate_nc",
        json={
            "metric": "nc-schwarzschild",
            "particle": "massive",
            "M": 1.0,
            "theta": 0.05,
            "E": 0.52,
            "L": 4.0,
            "r0": 20.0,
            "radial_sign": "in",
            "phi_max": 1.0,
            "n": 200,
        },
    )

    assert response.status_code == 400
    assert response.json() == {"detail": "NC orbit integration reached nonfinite acceleration."}

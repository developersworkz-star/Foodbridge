from app.utils import geo


def test_haversine_known_distance():
    d = geo.haversine_km(28.6139, 77.2090, 19.0760, 72.8777)      # Delhi -> Mumbai
    assert 1135 < d < 1165


def test_haversine_zero_and_symmetry():
    assert geo.haversine_km(16.5, 80.6, 16.5, 80.6) == 0
    assert abs(geo.haversine_km(10, 20, 11, 21) - geo.haversine_km(11, 21, 10, 20)) < 1e-9


def test_coarse_hides_exact_location():
    c = geo.coarse(16.506174, 80.648015)
    assert c == {"lat": 16.51, "lng": 80.65}
    assert geo.haversine_km(16.506174, 80.648015, c["lat"], c["lng"]) < 1.0


def test_valid_latlng():
    assert geo.valid_latlng(16.5, 80.6)
    for bad in ((91, 0), (0, 181), (None, 5), ("1", 2), (0, 0), (True, 5)):
        assert not geo.valid_latlng(*bad)


def test_distance_between_handles_missing():
    assert geo.distance_between(None, {"lat": 1, "lng": 1}) is None
    assert geo.distance_between({"lat": "x", "lng": 1}, {"lat": 1, "lng": 1}) is None

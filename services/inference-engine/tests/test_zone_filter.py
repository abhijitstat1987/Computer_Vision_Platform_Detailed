"""
Tests for zone_filter.py — point-in-polygon, bbox filtering, polygon parsing/scaling.
Pure math — no external dependencies required.
"""
import json
import sys
import os
import unittest

# Make the parent directory importable
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from zone_filter import (  # noqa: E402
    point_in_polygon,
    bbox_center_in_polygon,
    filter_detections,
    parse_polygon_json,
    scale_polygon,
)

SQUARE = [(0, 0), (100, 0), (100, 100), (0, 100)]   # unit square 0-100


class TestPointInPolygon(unittest.TestCase):
    def test_center_of_square_is_inside(self):
        assert point_in_polygon(50, 50, SQUARE) is True

    def test_corner_adjacency(self):
        # Edge cases near boundary — result is implementation-defined, just must not crash
        point_in_polygon(0, 0, SQUARE)
        point_in_polygon(100, 100, SQUARE)

    def test_outside_square(self):
        assert point_in_polygon(150, 50, SQUARE) is False
        assert point_in_polygon(50, 150, SQUARE) is False
        assert point_in_polygon(-10, 50, SQUARE) is False

    def test_no_polygon_returns_true(self):
        assert point_in_polygon(999, 999, []) is True
        assert point_in_polygon(999, 999, [(0, 0), (1, 1)]) is True  # < 3 points

    def test_triangle(self):
        triangle = [(0, 0), (100, 0), (50, 100)]
        assert point_in_polygon(50, 40, triangle) is True
        assert point_in_polygon(5, 90, triangle) is False

    def test_concave_polygon(self):
        # L-shaped polygon
        l_shape = [(0, 0), (60, 0), (60, 40), (40, 40), (40, 80), (0, 80)]
        assert point_in_polygon(20, 20, l_shape) is True   # top-left block
        assert point_in_polygon(20, 60, l_shape) is True   # bottom-left block
        assert point_in_polygon(55, 60, l_shape) is False  # notch area


class TestBboxCenterInPolygon(unittest.TestCase):
    def _det(self, x, y):
        return {"x": float(x), "y": float(y), "w": 20.0, "h": 20.0, "conf": 0.9, "class_name": "person"}

    def test_center_inside_polygon(self):
        assert bbox_center_in_polygon(self._det(50, 50), SQUARE) is True

    def test_center_outside_polygon(self):
        assert bbox_center_in_polygon(self._det(200, 200), SQUARE) is False

    def test_empty_polygon_always_true(self):
        assert bbox_center_in_polygon(self._det(999, 999), []) is True


class TestFilterDetections(unittest.TestCase):
    def _dets(self, coords):
        return [{"x": float(x), "y": float(y), "w": 10.0, "h": 10.0, "conf": 0.9, "class_name": "person"}
                for x, y in coords]

    def test_filters_out_of_zone_detections(self):
        dets = self._dets([(50, 50), (200, 200), (30, 70)])
        result = filter_detections(dets, SQUARE)
        xs = [d["x"] for d in result]
        assert 50.0 in xs
        assert 30.0 in xs
        assert 200.0 not in xs

    def test_empty_polygon_returns_all(self):
        dets = self._dets([(999, 999)])
        assert filter_detections(dets, []) == dets

    def test_empty_detections_returns_empty(self):
        assert filter_detections([], SQUARE) == []


class TestParsePolygonJson(unittest.TestCase):
    def test_list_of_lists(self):
        raw = [[0, 0], [100, 0], [100, 100], [0, 100]]
        result = parse_polygon_json(raw)
        assert result == [(0.0, 0.0), (100.0, 0.0), (100.0, 100.0), (0.0, 100.0)]

    def test_json_string(self):
        raw = json.dumps([[0, 0], [100, 0], [100, 100], [0, 100]])
        result = parse_polygon_json(raw)
        assert result == [(0.0, 0.0), (100.0, 0.0), (100.0, 100.0), (0.0, 100.0)]

    def test_none_returns_empty(self):
        assert parse_polygon_json(None) == []

    def test_empty_list_returns_empty(self):
        assert parse_polygon_json([]) == []

    def test_ignores_short_tuples(self):
        raw = [[0], [1, 2], [3, 4]]
        result = parse_polygon_json(raw)
        # Only [1,2] and [3,4] have >= 2 elements
        assert len(result) == 2


class TestScalePolygon(unittest.TestCase):
    def test_scale_up(self):
        poly = [(0.0, 0.0), (100.0, 100.0)]
        scaled = scale_polygon(poly, src_w=100, src_h=100, dst_w=200, dst_h=200)
        assert scaled == [(0.0, 0.0), (200.0, 200.0)]

    def test_scale_down(self):
        poly = [(200.0, 200.0)]
        scaled = scale_polygon(poly, src_w=200, src_h=200, dst_w=100, dst_h=100)
        assert scaled == [(100.0, 100.0)]

    def test_aspect_ratio_change(self):
        poly = [(100.0, 50.0)]
        scaled = scale_polygon(poly, src_w=200, src_h=100, dst_w=400, dst_h=400)
        assert scaled == [(200.0, 200.0)]

    def test_empty_polygon(self):
        assert scale_polygon([], 100, 100, 200, 200) == []


if __name__ == "__main__":
    unittest.main()

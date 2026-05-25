from typing import List, Tuple


def point_in_polygon(x: float, y: float, polygon: List[Tuple[float, float]]) -> bool:
    """Ray-casting algorithm for point-in-polygon test."""
    n = len(polygon)
    if n < 3:
        return True  # No polygon defined — allow all
    inside = False
    j = n - 1
    for i in range(n):
        xi, yi = polygon[i]
        xj, yj = polygon[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside


def bbox_center_in_polygon(det: dict, polygon: List[Tuple[float, float]]) -> bool:
    """Check if bounding box center falls within polygon."""
    if not polygon:
        return True
    return point_in_polygon(det["x"], det["y"], polygon)


def filter_detections(detections: List[dict], polygon: List[Tuple[float, float]]) -> List[dict]:
    """Return only detections whose center is inside the zone polygon."""
    if not polygon:
        return detections
    return [d for d in detections if bbox_center_in_polygon(d, polygon)]


def parse_polygon_json(polygon_json) -> List[Tuple[float, float]]:
    """Parse polygon from DB JSON (list of [x, y] pairs)."""
    if not polygon_json:
        return []
    if isinstance(polygon_json, list):
        return [(float(pt[0]), float(pt[1])) for pt in polygon_json if len(pt) >= 2]
    if isinstance(polygon_json, str):
        import json
        data = json.loads(polygon_json)
        return [(float(pt[0]), float(pt[1])) for pt in data if len(pt) >= 2]
    return []


def scale_polygon(polygon: List[Tuple[float, float]], src_w: int, src_h: int, dst_w: int, dst_h: int) -> List[Tuple[float, float]]:
    """Scale polygon coordinates from one resolution to another."""
    sx = dst_w / src_w
    sy = dst_h / src_h
    return [(x * sx, y * sy) for x, y in polygon]

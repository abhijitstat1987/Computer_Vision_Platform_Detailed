from typing import List


def iou(box_a: dict, box_b: dict) -> float:
    """Intersection-over-Union for two xywh bounding boxes."""
    ax, ay, aw, ah = box_a["x"], box_a["y"], box_a["w"], box_a["h"]
    bx, by, bw, bh = box_b["x"], box_b["y"], box_b["w"], box_b["h"]

    ax1, ay1, ax2, ay2 = ax - aw / 2, ay - ah / 2, ax + aw / 2, ay + ah / 2
    bx1, by1, bx2, by2 = bx - bw / 2, by - bh / 2, bx + bw / 2, by + bh / 2

    inter_x1 = max(ax1, bx1)
    inter_y1 = max(ay1, by1)
    inter_x2 = min(ax2, bx2)
    inter_y2 = min(ay2, by2)

    inter_area = max(0, inter_x2 - inter_x1) * max(0, inter_y2 - inter_y1)
    area_a = aw * ah
    area_b = bw * bh
    union_area = area_a + area_b - inter_area

    return inter_area / union_area if union_area > 0 else 0.0


def nms(violations: List[dict], iou_threshold: float = 0.5) -> List[dict]:
    """
    Non-max suppression across violations from multiple usecases.
    Keeps highest-confidence detection when boxes significantly overlap
    and belong to the same usecase type.
    """
    if not violations:
        return violations

    # Group by usecase
    by_usecase: dict = {}
    for v in violations:
        uc = v.get("usecase", "unknown")
        if uc not in by_usecase:
            by_usecase[uc] = []
        by_usecase[uc].append(v)

    result = []
    for uc_violations in by_usecase.values():
        # Sort by confidence descending
        sorted_v = sorted(uc_violations, key=lambda x: x.get("confidence", 0), reverse=True)
        kept = []
        for candidate in sorted_v:
            suppress = False
            for kept_v in kept:
                if "bbox" in candidate and "bbox" in kept_v:
                    overlap = iou(candidate["bbox"], kept_v["bbox"])
                    if overlap > iou_threshold:
                        suppress = True
                        break
            if not suppress:
                kept.append(candidate)
        result.extend(kept)

    return result


def deduplicate_by_camera(violations: List[dict], existing_keys: set) -> List[dict]:
    """
    Remove violations that were already generated recently for the same camera+usecase.
    existing_keys: set of "camera_id:usecase_type" strings from Redis cooldown check.
    """
    return [v for v in violations if f"{v.get('camera_id')}:{v.get('usecase')}" not in existing_keys]

from .ppe_detector import PPEDetector
from .tamper_detector import TamperDetector
from .fire_detector import FireDetector
from .intrusion_detector import IntrusionDetector
from .barricade_detector import BarricadeDetector
from .height_detector import WorkAtHeightDetector
from .fall_detector import PersonFallDetector
from .nomotion_detector import NoMotionDetector
from .lifting_detector import LiftingDetector

DETECTOR_MAP = {
    "ppe": PPEDetector,
    "tamper": TamperDetector,
    "fire": FireDetector,
    "intrusion": IntrusionDetector,
    "barricade": BarricadeDetector,
    "height": WorkAtHeightDetector,
    "fall": PersonFallDetector,
    "nomotion": NoMotionDetector,
    "lifting": LiftingDetector,
}

"""
LLM instruction layer — parses natural-language download/training requests
into structured actions. Uses Claude Haiku if ANTHROPIC_API_KEY is set,
falls back to a simple regex parser.
"""
from __future__ import annotations
import json
import re
from typing import Optional

COCO_CATEGORIES = [
    "person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat",
    "traffic light", "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat",
    "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe", "backpack",
    "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball",
    "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket",
    "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple",
    "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake",
    "chair", "couch", "potted plant", "bed", "dining table", "toilet", "tv", "laptop",
    "mouse", "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink",
    "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier",
    "toothbrush",
]

_SYSTEM_PROMPT = f"""You are a dataset download assistant for a computer vision safety platform.
Parse the user's instruction and respond ONLY with a JSON object (no markdown):
{{
  "source": "coco" | "imagenet" | "openimages",
  "categories": ["cat1", "cat2"],
  "max_images": 100,
  "split": "val" | "train",
  "labeled": true,
  "purpose": "training" | "validation" | "finetuning",
  "reply": "brief friendly one-sentence summary of what you will do"
}}

Rules:
- Default source is "coco", default max_images is 100, default split is "val", default labeled is true.
- For COCO, map user categories to the closest COCO category from this list:
  {", ".join(COCO_CATEGORIES)}
- If the user says "train" or "finetune", set purpose accordingly and split to "train".
- Cap max_images at 5000.
- If unclear, guess sensibly and mention it in reply."""


async def parse_instruction(
    message: str,
    history: list[dict],
    anthropic_key: str = "",
) -> dict:
    """Return a parsed action dict from the user's natural-language instruction."""

    if anthropic_key:
        try:
            import anthropic
            client = anthropic.AsyncAnthropic(api_key=anthropic_key)
            # Build history: Anthropic requires alternating user/assistant, first must be user
            raw_history = [{"role": m["role"], "content": m["content"]} for m in history[-6:]]
            # Drop leading assistant messages so the first message is always from user
            while raw_history and raw_history[0]["role"] != "user":
                raw_history.pop(0)
            raw_history.append({"role": "user", "content": message})
            resp = await client.messages.create(
                model="claude-haiku-4-5-20251001",
                max_tokens=512,
                system=_SYSTEM_PROMPT,
                messages=raw_history,
            )
            raw = resp.content[0].text.strip()
            # Strip markdown code fences if LLM adds them
            raw = re.sub(r"^```[a-z]*\n?", "", raw).rstrip("`").strip()
            return json.loads(raw)
        except Exception:
            pass  # fall through to regex

    return _regex_parse(message)


def _regex_parse(msg: str) -> dict:
    low = msg.lower()

    # Count
    m = re.search(r"\b(\d[\d,]*)\b", msg.replace(",", ""))
    count = min(int(m.group(1)) if m else 100, 5000)

    # Source
    source = "imagenet" if "imagenet" in low else "openimages" if "open image" in low else "coco"

    # Categories — match COCO category names in message
    cats = [c for c in COCO_CATEGORIES if c in low]
    if not cats:
        cats = ["person"]

    # Split
    split = "train" if re.search(r"\btrain\b", low) else "val"

    # Labels
    labeled = any(w in low for w in ["label", "annotated", "bbox", "train", "finetune", "yolo"])

    # Purpose
    purpose = "training" if any(w in low for w in ["train", "finetune"]) else "validation"

    reply = (
        f"I'll download up to {count} images of {', '.join(cats)} "
        f"from {source.upper()} ({split} split)"
        f"{' with annotations' if labeled else ' (images only)'}."
    )

    return {
        "source": source,
        "categories": cats[:5],
        "max_images": count,
        "split": split,
        "labeled": labeled,
        "purpose": purpose,
        "reply": reply,
    }

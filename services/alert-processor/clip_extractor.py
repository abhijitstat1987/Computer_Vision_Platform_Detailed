import asyncio
import os
import logging
from config import NAS_BASE_PATH, FFMPEG_PATH, CLIP_DURATION_SECS, CLIP_PRE_SECS

logger = logging.getLogger(__name__)

CLIPS_DIR = os.path.join(NAS_BASE_PATH, "clips")
RECORDINGS_DIR = os.path.join(NAS_BASE_PATH, "recordings")
os.makedirs(CLIPS_DIR, exist_ok=True)


async def extract_clip(camera_id: str, violation_timestamp: float, violation_id: str) -> str | None:
    """
    Extract a 10-second clip (CLIP_PRE_SECS before + remainder after violation)
    from the continuous NAS recording using FFmpeg.
    Returns the clip path or None on failure.
    """
    output_path = os.path.join(CLIPS_DIR, f"{violation_id}.mp4")
    recording_file = os.path.join(RECORDINGS_DIR, camera_id, "live.mp4")

    if not os.path.exists(recording_file):
        # Try segmented recording files
        recording_file = _find_nearest_segment(camera_id, violation_timestamp)
        if not recording_file:
            logger.warning(f"No recording found for camera {camera_id} at {violation_timestamp}")
            return None

    start_time = max(0, violation_timestamp - CLIP_PRE_SECS)

    cmd = [
        FFMPEG_PATH, "-y",
        "-i", recording_file,
        "-ss", str(start_time),
        "-t", str(CLIP_DURATION_SECS),
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "23",
        "-vf", "scale=1280:720",
        "-an",  # no audio
        output_path,
    ]

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.PIPE,
        )
        _, stderr = await asyncio.wait_for(proc.communicate(), timeout=30)

        if proc.returncode != 0:
            logger.error(f"FFmpeg failed for {violation_id}: {stderr.decode()[:200]}")
            return None

        logger.info(f"Clip extracted: {output_path}")
        return output_path
    except asyncio.TimeoutError:
        logger.error(f"FFmpeg timeout for violation {violation_id}")
        return None
    except Exception as e:
        logger.error(f"Clip extraction error: {e}")
        return None


def _find_nearest_segment(camera_id: str, ts: float) -> str | None:
    """Find the nearest recording segment file for a given timestamp."""
    seg_dir = os.path.join(RECORDINGS_DIR, camera_id)
    if not os.path.exists(seg_dir):
        return None

    segments = sorted([
        f for f in os.listdir(seg_dir) if f.endswith(".mp4")
    ])

    if not segments:
        return None

    # Return the most recent segment (simplification — proper implementation
    # would check timestamps in segment filenames)
    return os.path.join(seg_dir, segments[-1])


async def start_continuous_recording(camera_id: str, rtsp_url: str) -> asyncio.subprocess.Process | None:
    """
    Start FFmpeg continuous segmented recording of RTSP stream to NAS.
    Segments every 5 minutes for efficient seeking.
    Should be started by stream-ingester alongside each RTSPReader.
    """
    rec_dir = os.path.join(RECORDINGS_DIR, camera_id)
    os.makedirs(rec_dir, exist_ok=True)
    segment_path = os.path.join(rec_dir, "segment_%04d.mp4")

    cmd = [
        FFMPEG_PATH,
        "-rtsp_transport", "tcp",
        "-i", rtsp_url,
        "-c", "copy",
        "-f", "segment",
        "-segment_time", "300",  # 5-minute segments
        "-segment_wrap", "12",   # keep last 12 segments (1 hour)
        "-reset_timestamps", "1",
        segment_path,
    ]

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.DEVNULL,
        )
        logger.info(f"Continuous recording started for camera {camera_id}")
        return proc
    except Exception as e:
        logger.error(f"Failed to start recording for {camera_id}: {e}")
        return None

"""Codifica una secuencia de fotogramas JPEG a MP4 H.264 para TikTok."""
import os
import subprocess
import sys

import imageio_ffmpeg

if len(sys.argv) < 3:
    raise SystemExit("Uso: python encode.py <carpeta-fotogramas> <salida.mp4> [fps]")

frames_dir = sys.argv[1]
out_path = sys.argv[2]
fps = sys.argv[3] if len(sys.argv) > 3 else "30"

ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
cmd = [
    ffmpeg,
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-framerate",
    str(fps),
    "-start_number",
    "0",
    "-i",
    os.path.join(frames_dir, "%05d.jpg"),
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-an",
    out_path,
]
subprocess.run(cmd, check=True)
print("Codificado:", out_path, f"{os.path.getsize(out_path) / 1024 / 1024:.2f} MB")

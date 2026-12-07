"""Focused verification of the newly rendered holes-255 delivery, not app tests."""
import json
from pathlib import Path
import subprocess
import numpy as np

folder = Path(__file__).resolve().parent
movie = folder / "xor-binokl-color-holes-255-4k.mp4"
def ffmpeg(*args):
    return subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", *args],
                          check=True, capture_output=True).stdout

proof = json.loads((folder / "video-verification.json").read_text(encoding="utf-8"))
video = proof["delivery_4k"]
assert (video["width"], video["height"], video["avg_frame_rate"], int(video["nb_read_packets"])) == (4096, 2160, "12/1", 3577)
pcm = np.frombuffer(ffmpeg("-i", str(movie), "-map", "0:a:0", "-f", "f32le", "-acodec", "pcm_f32le", "pipe:1"), dtype="<f4").reshape(-1, 2)
assert np.isfinite(pcm).all()
peak = np.max(np.abs(pcm), axis=0)
rms = np.sqrt(np.mean(pcm.astype(np.float64) ** 2, axis=0))
stereo_rms = float(np.sqrt(np.mean((pcm[:, 0].astype(np.float64) - pcm[:, 1]) ** 2)))
assert (peak < 1).all() and (rms > .001).all() and stereo_rms > .001
expected_samples = proof["audio"]["samples"]
assert abs(len(pcm) - expected_samples) <= 2048

rgba = np.frombuffer(ffmpeg("-ss", "163.666667", "-i", str(movie), "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"), dtype=np.uint8).reshape(2160, 4096, 3)
padding = np.concatenate((rgba[:52].reshape(-1, 3), rgba[-52:].reshape(-1, 3)))
padding_max = int(padding.max())
padding_mean = float(padding.mean())
padding_p99 = float(np.percentile(padding, 99))
# H.264 transform/chroma filtering can leave a few values around the picture
# boundary. Check the black level statistically; do not demand lossless RGB.
assert padding_mean < 1 and padding_p99 <= 2
interior = np.concatenate((rgba[:40].reshape(-1, 3), rgba[-40:].reshape(-1, 3)))
interior_max = int(interior.max())
edge_max = int(max(rgba[40:56].max(), rgba[-56:-40].max()))
assert interior_max == 0  # Exclude one 16-pixel codec block at each picture edge.

frames = [0, 396, 1419, 1964, 2480, 3576]
selection = "+".join(f"eq(n,{frame})" for frame in frames)
ffmpeg("-y", "-i", str(movie), "-vf", f"select='{selection}',scale=768:405:flags=neighbor,tile=3x2", "-frames:v", "1", str(folder / "delivery-contact-sheet.png"))
result = {
    "video":movie.name, "frames":3577, "dimensions":[4096,2160], "fps":"12/1",
    "decoded_audio":{"samples_per_channel":len(pcm), "expected_samples":expected_samples,
                     "finite":True, "peak_by_channel":peak.tolist(), "rms_by_channel":rms.tolist(),
                     "stereo_difference_rms":stereo_rms, "clipped_samples":int(np.count_nonzero(np.abs(pcm) >= 1))},
    "black_padding":{"expected_top_bottom":56, "checked_outer_rows_each":52, "max_rgb":padding_max,
                     "mean_rgb":padding_mean, "p99_rgb":padding_p99,
                     "interior_rows_each":40, "interior_max_rgb":interior_max,
                     "boundary_rows_each":16, "boundary_max_rgb":edge_max,
                     "note":"A few lossy H.264 boundary residuals are not a full-range/black-level error."},
    "contact_sheet":{"file":"delivery-contact-sheet.png", "selected_frame_indices":frames},
    "scope":"Delivery dimensions/frame count, complete decoded AAC signal, representative padding, and six-frame visual sheet; no application tests."
}
(folder / "delivery-checks.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
print(json.dumps(result, indent=2), flush=True)

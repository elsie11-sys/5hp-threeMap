"""
Remove the dark overlay layer to reveal the school building background image.

Strategy: Use alpha-inverse compositing only on dark, low-saturation pixels
(those that are background masked by overlay). UI elements (bright, saturated,
or light blue) are left untouched.
"""
from PIL import Image
import numpy as np

SRC = r'C:\Users\16413\.minimax\v2\assets\2026\08\23\20-09-34-112-asset_20260823-200934-112_0ae511ca9188_6efe0bae-image.png'

# Observed overlay color (from sampling pure background edges)
# Sampled background colors are around (15-30, 15-30, 20-40) range, slightly blueish
OVERLAY_RGB = np.array([20, 24, 34], dtype=np.float32)

img = Image.open(SRC).convert('RGB')
arr = np.array(img, dtype=np.float32)  # H, W, 3
H, W, _ = arr.shape
print(f'Loaded {W}x{H}')

# For each pixel, decide if it is "background masked by overlay" or "UI element".
# Heuristic:
#   - max channel value < 90 AND saturation low  -> background
#   - otherwise -> UI (keep as is)
max_c = arr.max(axis=2)
min_c = arr.min(axis=2)
sat = (max_c - min_c)  # simple saturation proxy

# Mask: True where pixel is likely a dim background region
bg_mask = (max_c < 90) & (sat < 25)
print(f'Background pixel ratio: {bg_mask.mean():.3f}')

# In the background region, estimate alpha per-pixel using the observed overlay
# and the current pixel value:
#   current = original * (1 - a) + overlay * a
#   original = (current - overlay * a) / (1 - a)
# We don't know original, but we can use:
#   assume overlay is the dominant dark color; if pixel == overlay, then original
#   can be anything (underdetermined). Instead, we *darken-subtract* approach:
#   treat as if alpha = 0.9 uniform, then original = (current - overlay * 0.9) / 0.1
#   but that may over-brighten.
# A safer approach: blend between current and a much-brighter version using
# distance from the overlay color.
# Distance of each bg pixel from overlay color:
diff = arr - OVERLAY_RGB
dist = np.sqrt((diff * diff).sum(axis=2))  # H, W

# Normalize: pixels far from overlay are likely bright (e.g. UI) -> already excluded by mask.
# We map dist to a "boost factor" via lookup, but simpler:
# Treat bg pixels with `current = overlay * (1 - a) + orig * a` (alpha for overlay).
# We approximate `a` by 1 - (current / overlay) per channel, clipped, then average.
# Even simpler & more robust: gamma + brightness boost for bg pixels.
#
# Implement: per-pixel, if bg_mask, do
#   factor = (255 - overlay) / (current - overlay)  -- not stable.
# Use a smooth boost:
#   boost = 1 / (1 - alpha_target)  (clipped)
# where alpha_target is the overlay alpha we want to "remove" (0.85 ~ 0.92).
ALPHA = 0.88
result = arr.copy()
mask3 = np.stack([bg_mask] * 3, axis=2)
orig = (arr - OVERLAY_RGB * ALPHA) / (1.0 - ALPHA)
orig = np.clip(orig, 0, 255)
result = np.where(mask3, orig, arr)

# Light denoise / slight contrast to keep the result looking natural
# Avoid blowing out any channel
result = np.clip(result, 0, 255).astype(np.uint8)

out = Image.fromarray(result, mode='RGB')
out_path = r'D:/ThreeProject-gd/background_fix/result_v1.png'
out.save(out_path)
print(f'Saved {out_path}')

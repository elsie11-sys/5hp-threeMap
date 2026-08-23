"""
v5: Use color distance from the assumed overlay color as the primary mask
signal. Pixels close to the overlay color are almost certainly masked
background; pixels far away (any UI element with real color) are kept
untouched. This avoids the over-restoration seen in v1 (where bright UI
elements were also "restored" and lost their color).
"""
from PIL import Image
import numpy as np

SRC = r'C:\Users\16413\.minimax\v2\assets\2026\08\23\20-09-34-112-asset_20260823-200934-112_0ae511ca9188_6efe0bae-image.png'

OVERLAY_RGB = np.array([20.0, 24.0, 34.0])
ALPHA = 0.88

img = Image.open(SRC).convert('RGB')
arr = np.array(img, dtype=np.float32)
H, W, _ = arr.shape
print(f'Loaded {W}x{H}')

# Per-pixel distance from the overlay color
diff = arr - OVERLAY_RGB
dist = np.sqrt((diff * diff).sum(axis=2))

# Pixels very close to the overlay color (and dark) are masked background
# We also require the pixel to be dim, to avoid matching dark-but-real UI colors
max_c = arr.max(axis=2)
min_c = arr.min(axis=2)
sat = max_c - min_c

# Background = close to overlay color AND dim AND low saturation
# dist_threshold = 25, max_c < 70, sat < 20
bg_mask = (dist < 25) & (max_c < 70) & (sat < 20)
print(f'Background mask: {bg_mask.mean():.3f}')

mask3 = np.stack([bg_mask] * 3, axis=2)
orig = (arr - OVERLAY_RGB * ALPHA) / (1.0 - ALPHA)
orig = np.clip(orig, 0, 255)
result = np.where(mask3, orig, arr)
result = np.clip(result, 0, 255).astype(np.uint8)

out_path = r'D:/ThreeProject-gd/background_fix/result_v5.png'
Image.fromarray(result, mode='RGB').save(out_path)
print(f'Saved {out_path}')

Image.fromarray((bg_mask.astype(np.uint8) * 255), mode='L').save(r'D:/ThreeProject-gd/background_fix/mask_v5.png')

"""
v8: Final pass - use a soft (float) mask to avoid hard boundaries.
The mask is a smoothed float [0,1] field. We blend between the original
pixel and the alpha-inverse-restored pixel using the mask value.
"""
from PIL import Image, ImageFilter
import numpy as np

SRC = r'C:\Users\16413\.minimax\v2\assets\2026\08\23\20-09-34-112-asset_20260823-200934-112_0ae511ca9188_6efe0bae-image.png'

OVERLAY_RGB = np.array([20.0, 24.0, 34.0])
ALPHA = 0.85  # slightly gentler to avoid overshoot

img = Image.open(SRC).convert('RGB')
arr = np.array(img, dtype=np.float32)
H, W, _ = arr.shape
print(f'Loaded {W}x{H}')

diff = arr - OVERLAY_RGB
dist = np.sqrt((diff * diff).sum(axis=2))
max_c = arr.max(axis=2)
min_c = arr.min(axis=2)
sat = max_c - min_c

# Continuous "background-ness" score: 1 where pixel looks like masked bg, 0 elsewhere
bg_score = np.clip((25 - dist) / 12.0, 0, 1) * \
           np.clip((65 - max_c) / 25.0, 0, 1) * \
           np.clip((18 - sat) / 10.0, 0, 1)
# Threshold weakly: keep only confident areas
binary_bg = (bg_score > 0.5)

# Morphological opening via numpy
def binary_erode(mask, iters=1):
    m = mask.astype(bool)
    for _ in range(iters):
        m = m & np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1)
    return m

def binary_dilate(mask, iters=1):
    m = mask.astype(bool)
    for _ in range(iters):
        m = m | np.roll(m, 1, 0) | np.roll(m, -1, 0) | np.roll(m, 1, 1) | np.roll(m, -1, 1)
    return m

binary_bg = binary_erode(binary_bg, iters=3)
binary_bg = binary_dilate(binary_bg, iters=2)

# Convert to soft float and blur
soft = binary_bg.astype(np.float32)
soft_pil = Image.fromarray((soft * 255).astype(np.uint8), mode='L')
soft_blur = np.array(soft_pil.filter(ImageFilter.GaussianBlur(radius=4)),
                     dtype=np.float32) / 255.0
print(f'Soft mask coverage (>0.3): {(soft_blur > 0.3).mean():.3f}')

# Apply soft alpha-inverse composite
orig = (arr - OVERLAY_RGB * ALPHA) / (1.0 - ALPHA)
orig = np.clip(orig, 0, 255)

# Blend per channel
soft3 = np.stack([soft_blur] * 3, axis=2)
result = arr * (1 - soft3) + orig * soft3
result = np.clip(result, 0, 255).astype(np.uint8)

out_path = r'D:/ThreeProject-gd/background_fix/result_v8.png'
Image.fromarray(result, mode='RGB').save(out_path)
print(f'Saved {out_path}')

Image.fromarray((soft_blur * 255).astype(np.uint8), mode='L').save(r'D:/ThreeProject-gd/background_fix/mask_v8.png')

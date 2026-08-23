"""
v6: Improve on v5 with mask cleanup.
- Slightly tighten the distance/color criteria.
- Morphological opening (numpy) to remove small isolated spots.
- Light Gaussian blur on the mask so the alpha-inverse boundary is smooth.
"""
from PIL import Image, ImageFilter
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

max_c = arr.max(axis=2)
min_c = arr.min(axis=2)
sat = max_c - min_c

# Background = close to overlay color AND dim AND low saturation
bg_mask = (dist < 22) & (max_c < 65) & (sat < 18)
print(f'Raw bg mask: {bg_mask.mean():.3f}')

# Morphological cleanup using numpy stride ops.
# 3x3 cross erode then dilate (open) to drop isolated small regions.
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

# Open: erode then dilate (removes small specks)
opened = binary_erode(bg_mask, iters=1)
opened = binary_dilate(opened, iters=1)
print(f'After open: {opened.mean():.3f}')

# Smooth the mask with a small Gaussian blur on the [0,1] float
mask_smooth = opened.astype(np.float32)
mask_pil = Image.fromarray((mask_smooth * 255).astype(np.uint8), mode='L')
mask_blurred = np.array(
    mask_pil.filter(ImageFilter.GaussianBlur(radius=2)),
    dtype=np.float32
) / 255.0

# Hard-threshold the smoothed mask
final_mask = (mask_blurred > 0.4).astype(np.float32)
print(f'Final mask: {final_mask.mean():.3f}')

# Apply alpha-inverse composite
mask3 = np.stack([final_mask] * 3, axis=2)
orig = (arr - OVERLAY_RGB * ALPHA) / (1.0 - ALPHA)
orig = np.clip(orig, 0, 255)
result = np.where(mask3, orig, arr)
result = np.clip(result, 0, 255).astype(np.uint8)

out_path = r'D:/ThreeProject-gd/background_fix/result_v6.png'
Image.fromarray(result, mode='RGB').save(out_path)
print(f'Saved {out_path}')

Image.fromarray((final_mask * 255).astype(np.uint8), mode='L').save(r'D:/ThreeProject-gd/background_fix/mask_v6.png')

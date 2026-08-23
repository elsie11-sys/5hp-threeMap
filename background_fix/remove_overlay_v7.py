"""
v7: More aggressive morphological cleanup. Use larger erosion iterations
to drop scattered small dark specks (which were causing salt-and-pepper
artifacts in v6), then restore the surviving regions with mild dilation
plus a light blur to keep the boundary smooth.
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

diff = arr - OVERLAY_RGB
dist = np.sqrt((diff * diff).sum(axis=2))
max_c = arr.max(axis=2)
min_c = arr.min(axis=2)
sat = max_c - min_c

bg_mask = (dist < 22) & (max_c < 65) & (sat < 18)
print(f'Raw bg mask: {bg_mask.mean():.3f}')

# Morphological ops via numpy shifts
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

# Open with stronger erosion
opened = binary_erode(bg_mask, iters=3)
opened = binary_dilate(opened, iters=2)
print(f'After open (erode 3 + dilate 2): {opened.mean():.3f}')

# Smooth the mask
mask_pil = Image.fromarray((opened.astype(np.float32) * 255).astype(np.uint8), mode='L')
mask_blurred = np.array(
    mask_pil.filter(ImageFilter.GaussianBlur(radius=3)),
    dtype=np.float32
) / 255.0
final_mask = (mask_blurred > 0.4).astype(np.float32)
print(f'Final mask: {final_mask.mean():.3f}')

mask3 = np.stack([final_mask] * 3, axis=2)
orig = (arr - OVERLAY_RGB * ALPHA) / (1.0 - ALPHA)
orig = np.clip(orig, 0, 255)
result = np.where(mask3, orig, arr)
result = np.clip(result, 0, 255).astype(np.uint8)

out_path = r'D:/ThreeProject-gd/background_fix/result_v7.png'
Image.fromarray(result, mode='RGB').save(out_path)
print(f'Saved {out_path}')

Image.fromarray((final_mask * 255).astype(np.uint8), mode='L').save(r'D:/ThreeProject-gd/background_fix/mask_v7.png')

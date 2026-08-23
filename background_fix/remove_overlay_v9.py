"""
v9: Combine v7 coverage (cast a wider net) with v8 smoothing (soft mask).
Wider raw mask + larger erosion to drop specks, then soft blend.
"""
from PIL import Image, ImageFilter
import numpy as np

SRC = r'C:\Users\16413\.minimax\v2\assets\2026\08\23\20-09-34-112-asset_20260823-200934-112_0ae511ca9188_6efe0bae-image.png'

OVERLAY_RGB = np.array([20.0, 24.0, 34.0])
ALPHA = 0.85

img = Image.open(SRC).convert('RGB')
arr = np.array(img, dtype=np.float32)
H, W, _ = arr.shape
print(f'Loaded {W}x{H}')

diff = arr - OVERLAY_RGB
dist = np.sqrt((diff * diff).sum(axis=2))
max_c = arr.max(axis=2)
sat = arr.max(axis=2) - arr.min(axis=2)

# Slightly looser raw mask
binary_bg = (dist < 28) & (max_c < 75) & (sat < 22)
print(f'Raw bg mask: {binary_bg.mean():.3f}')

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

# Aggressive opening to drop specks
opened = binary_erode(binary_bg, iters=2)
opened = binary_dilate(opened, iters=2)
print(f'After open: {opened.mean():.3f}')

# Soft mask via blur
soft_pil = Image.fromarray((opened.astype(np.float32) * 255).astype(np.uint8), mode='L')
soft_blur = np.array(soft_pil.filter(ImageFilter.GaussianBlur(radius=5)),
                     dtype=np.float32) / 255.0
print(f'Soft mask (>0.3): {(soft_blur > 0.3).mean():.3f}')

# Soft alpha-inverse composite
orig = (arr - OVERLAY_RGB * ALPHA) / (1.0 - ALPHA)
orig = np.clip(orig, 0, 255)
soft3 = np.stack([soft_blur] * 3, axis=2)
result = arr * (1 - soft3) + orig * soft3
result = np.clip(result, 0, 255).astype(np.uint8)

out_path = r'D:/ThreeProject-gd/background_fix/result_v9.png'
Image.fromarray(result, mode='RGB').save(out_path)
print(f'Saved {out_path}')

Image.fromarray((soft_blur * 255).astype(np.uint8), mode='L').save(r'D:/ThreeProject-gd/background_fix/mask_v9.png')

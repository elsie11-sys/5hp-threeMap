"""
v2: block-based approach.
Divide the image into NxN blocks; for each block compute mean color and
std. If block is dark (mean max channel < threshold) AND homogeneous
(std < threshold), treat the entire block as background and apply
alpha-inverse composite. Otherwise leave the block alone.

This avoids touching UI panels (which are typically heterogeneous
internally: contain text, charts, etc.) while revealing the
homogeneous background.
"""
from PIL import Image
import numpy as np

SRC = r'C:\Users\16413\.minimax\v2\assets\2026\08\23\20-09-34-112-asset_20260823-200934-112_0ae511ca9188_6efe0bae-image.png'

OVERLAY_RGB = np.array([20, 24, 34], dtype=np.float32)
ALPHA = 0.88

img = Image.open(SRC).convert('RGB')
arr = np.array(img, dtype=np.float32)
H, W, _ = arr.shape
print(f'Loaded {W}x{H}')

BLOCK = 8  # 8x8 block
MEAN_MAX_THRESH = 60.0
STD_THRESH = 12.0

# Compute per-block mean and std
# arr shape: (H, W, 3) -> reshape to blocks
Hb = H // BLOCK
Wb = W // BLOCK
arr_b = arr[:Hb*BLOCK, :Wb*BLOCK].reshape(Hb, BLOCK, Wb, BLOCK, 3)
# Mean across the 8x8 block
mean = arr_b.mean(axis=(1, 3))  # (Hb, Wb, 3)
std = arr_b.std(axis=(1, 3))    # (Hb, Wb, 3)
mean_max = mean.max(axis=2)     # (Hb, Wb) - max channel of mean
mean_std = std.mean(axis=2)     # (Hb, Wb) - average std across channels

block_bg = (mean_max < MEAN_MAX_THRESH) & (mean_std < STD_THRESH)
print(f'Block bg ratio: {block_bg.mean():.3f}')

# Upsample mask to full resolution
mask = np.repeat(np.repeat(block_bg, BLOCK, axis=0), BLOCK, axis=1)
# Pad right/bottom if needed
if mask.shape[0] < H or mask.shape[1] < W:
    pad_h = H - mask.shape[0]
    pad_w = W - mask.shape[1]
    mask = np.pad(mask, ((0, pad_h), (0, pad_w)), mode='edge')
print(f'Final mask ratio: {mask.mean():.3f}')

# Apply alpha-inverse composite
mask3 = np.stack([mask] * 3, axis=2)
orig = (arr - OVERLAY_RGB * ALPHA) / (1.0 - ALPHA)
orig = np.clip(orig, 0, 255)
result = np.where(mask3, orig, arr)
result = np.clip(result, 0, 255).astype(np.uint8)

out_path = r'D:/ThreeProject-gd/background_fix/result_v2.png'
Image.fromarray(result, mode='RGB').save(out_path)
print(f'Saved {out_path}')

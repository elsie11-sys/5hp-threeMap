"""
v4: Build a soft mask using local statistics, then apply alpha-inverse
composite only where the mask is high (i.e. the pixel is part of a
large, dark, low-saturation, low-variance background region).

Steps:
1. Compute, for each pixel, a "dark+smooth" score using a moderate box blur.
2. Threshold + Gaussian smooth to get a soft [0,1] mask.
3. Apply alpha-inverse composite weighted by the mask.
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

# Heavy blur to estimate local mean color
blur_r = 35
blur = img.filter(ImageFilter.GaussianBlur(radius=blur_r))
blur_arr = np.array(blur, dtype=np.float32)
blur_max = blur_arr.max(axis=2)

# Difference between original and blur -> local variance proxy
diff = arr - blur_arr
var_proxy = np.sqrt((diff * diff).mean(axis=2))  # RMS difference

# Score: high when local mean is dark AND local variance is low
dark_score = np.clip(1.0 - blur_max / 80.0, 0, 1)   # 1 if mean <= 0, 0 if mean >= 80
smooth_score = np.clip(1.0 - var_proxy / 15.0, 0, 1)  # 1 if smooth, 0 if variance > 15

raw_mask = dark_score * smooth_score

# Smooth the mask to remove noise
mask_pil = Image.fromarray((raw_mask * 255).astype(np.uint8), mode='L')
mask_smooth = np.array(
    mask_pil.filter(ImageFilter.GaussianBlur(radius=8)),
    dtype=np.float32
) / 255.0

# Hard-threshold the smoothed mask to keep only confident background
# Use a moderate threshold to avoid touching UI panels
hard = (mask_smooth > 0.5).astype(np.float32)
print(f'Mask coverage: {hard.mean():.3f}')

# Apply alpha-inverse composite
mask3 = np.stack([hard] * 3, axis=2)
orig = (arr - OVERLAY_RGB * ALPHA) / (1.0 - ALPHA)
orig = np.clip(orig, 0, 255)
result = np.where(mask3, orig, arr)
result = np.clip(result, 0, 255).astype(np.uint8)

out_path = r'D:/ThreeProject-gd/background_fix/result_v4.png'
Image.fromarray(result, mode='RGB').save(out_path)
print(f'Saved {out_path}')

# Also save the mask for inspection
Image.fromarray((hard * 255).astype(np.uint8), mode='L').save(r'D:/ThreeProject-gd/background_fix/mask_v4.png')

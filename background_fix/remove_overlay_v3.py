"""
v3: frequency separation.
Blur the image heavily to get the "low frequency" component (the background
+ overlay). The "high frequency" component (img - blur) contains UI edges,
text, charts, etc. Apply alpha-inverse composite on the low-frequency part
only, then re-add the high-frequency detail. This preserves UI crispness
while revealing the background.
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

# Low frequency via heavy Gaussian blur
LOW_RADIUS = 25
low_pil = img.filter(ImageFilter.GaussianBlur(radius=LOW_RADIUS))
low = np.array(low_pil, dtype=np.float32)
high = arr - low  # detail (can be negative)

# Apply alpha-inverse composite on the low frequency
restored_low = (low - OVERLAY_RGB * ALPHA) / (1.0 - ALPHA)
restored_low = np.clip(restored_low, 0, 255)

# Recombine
result = np.clip(restored_low + high, 0, 255).astype(np.uint8)

out_path = r'D:/ThreeProject-gd/background_fix/result_v3.png'
Image.fromarray(result, mode='RGB').save(out_path)
print(f'Saved {out_path}')

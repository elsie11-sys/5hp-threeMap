from PIL import Image
img = Image.open(r'C:\Users\16413\.minimax\v2\assets\2026\08\23\20-09-34-112-asset_20260823-200934-112_0ae511ca9188_6efe0bae-image.png').convert('RGB')
w, h = img.size
print(f'size = {w}x{h}')

# Sample more points - look for places that might be background with building visible
# Around the title decor and gaps
points = {
    # Right side gaps between panels
    'right_gap_1': (1870, 200),
    'right_gap_2': (1870, 500),
    'right_gap_3': (1870, 700),
    'right_gap_4': (1870, 850),
    # Left side gaps between panels
    'left_gap_1': (50, 200),
    'left_gap_2': (50, 500),
    'left_gap_3': (50, 700),
    'left_gap_4': (50, 850),
    # Top gaps
    'top_gap_center': (640, 60),
    'top_gap_left': (300, 60),
    'top_gap_right': (1500, 60),
    # Bottom gaps
    'bottom_gap_left': (300, 1020),
    'bottom_gap_right': (1500, 1020),
    'bottom_gap_center': (960, 1020),
    # Center areas
    'center_1': (960, 230),
    'center_2': (960, 600),
    'center_3': (960, 800),
    'center_4': (960, 950),
    # Center bottom
    'center_bottom_1': (640, 950),
    'center_bottom_2': (1280, 950),
    # Above top panels but under top decor
    'above_myopia_panel': (50, 100),
    'above_myopia_panel_2': (300, 100),
    # Edges
    'far_left_top': (5, 250),
    'far_left_mid': (5, 500),
    'far_left_bottom': (5, 800),
    'far_right_top': (1915, 250),
    'far_right_mid': (1915, 500),
    'far_right_bottom': (1915, 800),
}
for name, (x, y) in points.items():
    if 0 <= x < w and 0 <= y < h:
        print(f'{name} ({x},{y}): {img.getpixel((x, y))}')

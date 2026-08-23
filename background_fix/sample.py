from PIL import Image
img = Image.open(r'C:\Users\16413\.minimax\v2\assets\2026\08\23\20-09-34-112-asset_20260823-200934-112_0ae511ca9188_6efe0bae-image.png').convert('RGB')
w, h = img.size
print(f'size = {w}x{h}')
points = {
    'top_decor': (640, 15),
    'top_blank_left': (5, 30),
    'top_blank_right': (1900, 30),
    'top_blank_above_myy': (5, 80),
    'gap_left_of_title': (5, 50),
    'gap_right_of_title': (1900, 50),
    'top_left_corner': (5, 5),
    'top_right_corner': (1900, 5),
    'middle_left_edge': (5, 400),
    'middle_right_edge': (1900, 400),
    'bottom_left': (5, 900),
    'bottom_right': (1900, 900),
    'mid_gap_below_title': (5, 145),
    'center_top': (960, 50),
    'right_top': (1750, 50),
    'left_under_decor': (5, 70),
    'between_panels_center': (960, 110),
    'right_of_top_decor': (1900, 90),
}
for name, (x, y) in points.items():
    if 0 <= x < w and 0 <= y < h:
        print(f'{name} ({x},{y}): {img.getpixel((x, y))}')

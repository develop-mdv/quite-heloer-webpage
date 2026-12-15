# Recreate public/og.png from the original application assets. Requires Pillow and DejaVu fonts.
from PIL import Image, ImageDraw, ImageFont, ImageOps

im = Image.new("RGB", (1200, 630), "#fbf8f3")
d = ImageDraw.Draw(im)
d.rounded_rectangle((713, 70, 1143, 559), radius=28, fill="#ede3f5", outline="#e1d3e6")
def font(family, size):
    return ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/{family}.ttf", size)
icon = Image.open("public/quiet-icon.png").convert("RGBA").resize((48, 48))
im.paste(icon, (65, 66), icon)
d.text((128, 72), "Quiet Helper", font=font("DejaVuSans-Bold", 29), fill="#211b2a")
d.text((67, 188), "На собеседование", font=font("DejaVuSerif", 55), fill="#211b2a")
d.text((67, 255), "с уверенностью.", font=font("DejaVuSerif", 55), fill="#50318b")
d.text((70, 367), "AI-помощник для собеседований", font=font("DejaVuSans", 25), fill="#605967")
d.text((70, 408), "Windows x64  ·  Бесплатное приложение", font=font("DejaVuSans", 21), fill="#605967")
shot = Image.open("public/screenshots/answer.webp").convert("RGB")
shot = ImageOps.contain(shot, (380, 420), Image.Resampling.LANCZOS)
mask = Image.new("L", shot.size)
ImageDraw.Draw(mask).rounded_rectangle((0,0,shot.width-1,shot.height-1), radius=12, fill=255)
im.paste(shot, (713+(430-shot.width)//2, 70+(489-shot.height)//2), mask)
im.save("public/og.png", optimize=True)

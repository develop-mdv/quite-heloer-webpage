# Recreate public/og.png from the original brand asset. Requires Pillow and DejaVu Sans.
from PIL import Image, ImageDraw, ImageFont
im = Image.new("RGB", (1200,630), "#0e0c15")
d=ImageDraw.Draw(im)
for x in range(610,1200,36):
    d.line((x,0,x,630),fill="#211a2d",width=1)
for y in range(0,630,36):
    d.line((608,y,1200,y),fill="#211a2d",width=1)
def font(size,bold=False):
    return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans"+("-Bold" if bold else "")+".ttf",size)
icon=Image.open("public/quiet-icon.png").convert("RGBA").resize((48,48))
im.paste(icon,(67,63),icon)
d.text((128,72),"Quiet Helper",font=font(28,True),fill="#fafafa")
d.text((68,195),"AI-помощник",font=font(70,True),fill="#fafafa")
d.text((70,282),"для технических",font=font(59,True),fill="#fafafa")
d.text((70,350),"собеседований",font=font(59,True),fill="#fafafa")
d.text((70,505),"Windows x64  ·  Своя модель  ·  Бесплатно",font=font(24),fill="#cbb7f7")
d.rounded_rectangle((722,110,1130,466),radius=22,fill="#191421",outline="#59437b",width=2)
d.rounded_rectangle((744,133,1108,178),radius=8,fill="#2a2037")
d.text((760,143),"Quiet Helper   /   SQL",font=font(18,True),fill="#d7c3fa")
d.text((754,219),"LEFT JOIN",font=font(40,True),fill="#e1ceff")
d.rounded_rectangle((752,295,1100,422),radius=9,fill="#110d17",outline="#33263e")
for i, line in enumerate(["SELECT u.name, o.id","FROM users u","LEFT JOIN orders o"]):
    d.text((774,310+i*32),line,font=font(18),fill="#ceafff" if i%2==0 else "#ded5ec")
im.save("public/og.png",optimize=True)

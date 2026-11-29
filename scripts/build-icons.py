"""Render the Friendly Feud code-native mark into platform icon sizes."""
from pathlib import Path
from math import hypot
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'public' / 'icons'
SCALE = 4
def point(x, y):
    return round(x * SCALE), round(y * SCALE)

def render():
    image = Image.new('RGBA', (512 * SCALE, 512 * SCALE))
    pixels = image.load()
    for y in range(image.height):
        for x in range(image.width):
            t = (x + y) / (image.width + image.height - 2)
            glow = max(0, 1 - hypot(x / image.width - .22, y / image.height - .08)) * .24
            base = [round(a + (b-a)*t) for a,b in zip((52,105,79),(20,56,46))]
            pixels[x,y] = (*[round(c+(g-c)*glow) for c,g in zip(base,(143,191,145))],255)
    back = Image.new('RGBA', image.size)
    draw = ImageDraw.Draw(back)
    draw.rounded_rectangle((*point(92,128),*point(300,303)), radius=40*SCALE, fill='#ffe8cf')
    draw.polygon([point(133,296),point(126,333),point(176,298)], fill='#ffe8cf')
    for start,end in [((151,183),(214,246)),((214,183),(151,246))]:
        draw.line([point(*start),point(*end)], fill='#a96945', width=21*SCALE)
        for x,y in [start,end]:
            r=10.5; draw.ellipse((*point(x-r,y-r),*point(x+r,y+r)),fill='#a96945')
    back = back.rotate(8, resample=Image.Resampling.BICUBIC, center=point(196,220))
    front = Image.new('RGBA', image.size)
    draw = ImageDraw.Draw(front)
    draw.rounded_rectangle((*point(220,218),*point(420,386)), radius=40*SCALE, fill='#bde5c5')
    draw.polygon([point(342,378),point(388,415),point(380,376)], fill='#bde5c5')
    draw.ellipse((*point(276,258),*point(364,346)),fill='#34694f')
    draw.ellipse((*point(296,278),*point(344,326)),fill='#bde5c5')
    front = front.rotate(-8,resample=Image.Resampling.BICUBIC,center=point(320,302))
    for tile in [back,front]:
        shadow=Image.new('RGBA',image.size,'#0a261d'); alpha=tile.getchannel('A').point(lambda a:round(a*.28)).filter(ImageFilter.GaussianBlur(12*SCALE)); shadow.putalpha(alpha)
        shifted=Image.new('RGBA',image.size);shifted.alpha_composite(shadow,(0,13*SCALE));image.alpha_composite(shifted);image.alpha_composite(tile)
    draw=ImageDraw.Draw(image)
    for start,end in [((365,124),(365,154)),((350,139),(380,139))]:
        draw.line([point(*start),point(*end)],fill='#f5cd72',width=9*SCALE)
        for x,y in [start,end]:
            draw.ellipse((*point(x-4.5,y-4.5),*point(x+4.5,y+4.5)),fill='#f5cd72')
    return image.convert('RGB')

if __name__ == '__main__':
    OUTPUT.mkdir(parents=True,exist_ok=True)
    image=render()
    for size in [16,32,48,180,192,512]:
        image.resize((size,size),Image.Resampling.LANCZOS).save(OUTPUT/f'icon-{size}.png')
    image.resize((256,256),Image.Resampling.LANCZOS).save(ROOT/'public'/'favicon.ico',sizes=[(16,16),(32,32),(48,48),(64,64),(128,128),(256,256)])

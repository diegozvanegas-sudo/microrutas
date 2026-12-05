"""Informe fotográfico · paso 1: prepara las fotos de un .zip para elegir las mejores.

Uso: python -I preparar.py <fotos.zip> <carpeta_de_trabajo>
Lee el .zip sin descomprimirlo y deja en la carpeta de trabajo:
  mini/          miniaturas de cada foto
  fotos.csv      nombre, día, hora, tamaño, nitidez, brillo y si se descartó sola (y por qué)
  grupos.json    "momentos": fotos del mismo día con menos de 20 s entre una y otra; de cada uno, la más nítida
  hojas/hNN.jpg  hojas de miniaturas numeradas por momento (36 por hoja) para revisarlas a ojo
Descarta sola: fotos verticales (casi siempre la pantalla con el número del lote), muy rojas o muy oscuras
(el dedo o el bolsillo). La nitidez NO descarta (mamparas, carnés y rótulos de cerca salen «poco nítidos» y
son buenos): solo sirve para elegir la mejor de cada momento. Solo lee el .zip: no cambia ni borra nada.
"""
import sys, io, csv, re, json, os, zipfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageOps, ImageDraw, ImageFont
import numpy as np

SEG_MOMENTO = 20      # fotos a menos de esto (segundos) son el mismo momento


def medir(datos):
    im = Image.open(io.BytesIO(datos)); im.draft('RGB', (800, 800))
    im = ImageOps.exif_transpose(im).convert('RGB')
    w, h = im.size
    g = np.asarray(im.convert('L').resize((640, max(1, int(640 * h / w)))), dtype=np.float32)
    c = g[int(g.shape[0] * .1):int(g.shape[0] * .7), :]          # sin la marca de agua ni el mapa
    lap = c[1:-1, 1:-1] * 4 - c[:-2, 1:-1] - c[2:, 1:-1] - c[1:-1, :-2] - c[1:-1, 2:]
    rgb = np.asarray(im.resize((160, max(1, int(160 * h / w)))), dtype=np.float32)
    rojo = float(np.mean((rgb[..., 0] > 150) & (rgb[..., 1] < 90) & (rgb[..., 2] < 110)))
    return im, w, h, float(lap.var()), float(g.mean()), rojo


def descarte(w, h, nitidez, brillo, rojo):
    if h > w: return 'vertical'
    if rojo > .5: return 'roja'
    if brillo < 45: return 'oscura'
    return ''


def hora_seg(h): return int(h[:2]) * 3600 + int(h[2:4]) * 60 + int(h[4:6])


def agrupar(filas):
    """filas ordenadas por día y hora → lista de momentos (cada uno, lista de filas)"""
    grupos, prev = [], None
    for f in filas:
        t = (f['dia'], hora_seg(f['hora']))
        if not prev or prev[0] != t[0] or t[1] - prev[1] > SEG_MOMENTO: grupos.append([])
        grupos[-1].append(f); prev = t
    return grupos


def hoja(items, salida, etiqueta, color='yellow'):
    """items: [(texto_numero, ruta_miniatura, subtitulo)] → una imagen de 6 columnas"""
    f = ImageFont.truetype('arialbd.ttf', 28); f2 = ImageFont.truetype('arial.ttf', 18)
    W, H, C = 300, 225, 6
    img = Image.new('RGB', (C * W, ((len(items) + C - 1) // C) * H), 'white'); d = ImageDraw.Draw(img)
    for j, (num, ruta, sub) in enumerate(items):
        im = Image.open(ruta); im.thumbnail((W - 4, H - 4)); X, Y = (j % C) * W, (j // C) * H
        img.paste(im, (X + 2, Y + 2))
        d.rectangle([X + 2, Y + 2, X + 8 + 17 * len(num), Y + 36], fill=color); d.text((X + 6, Y + 4), num, fill='black', font=f)
        d.text((X + 14 + 17 * len(num), Y + 8), sub, fill='white', font=f2, stroke_width=2, stroke_fill='black')
    img.save(salida, quality=75)


def main(zp, out):
    os.makedirs(out + '/mini', exist_ok=True); os.makedirs(out + '/hojas', exist_ok=True)
    z = zipfile.ZipFile(zp)
    nombres = [n for n in z.namelist() if n.lower().endswith(('.jpg', '.jpeg'))]
    datos = {n: z.read(n) for n in nombres}

    def uno(n):
        im, w, h, nit, bri, rojo = medir(datos[n])
        base = os.path.basename(n)
        t = im.copy(); t.thumbnail((360, 360)); t.save(f'{out}/mini/{base}', quality=80)
        m = re.search(r'(\d{8})_(\d{6})', base)
        return {'n': n, 'base': base, 'dia': m.group(1) if m else '00000000', 'hora': m.group(2) if m else '000000',
                'w': w, 'h': h, 'nitidez': round(nit), 'brillo': round(bri), 'descarte': descarte(w, h, nit, bri, rojo)}

    with ThreadPoolExecutor(8) as ex: filas = list(ex.map(uno, nombres))
    filas.sort(key=lambda f: (f['dia'], f['hora'], f['base']))
    with open(out + '/fotos.csv', 'w', newline='', encoding='utf-8') as fh:
        wr = csv.DictWriter(fh, fieldnames=list(filas[0].keys())); wr.writeheader(); wr.writerows(filas)

    momentos = []
    for g in agrupar(filas):
        buenas = [f for f in g if not f['descarte']]
        if not buenas: continue
        mejor = max(buenas, key=lambda f: f['nitidez'])
        momentos.append({'id': len(momentos) + 1, 'n': mejor['n'], 'base': mejor['base'], 'dia': mejor['dia'],
                         'hora': mejor['hora'], 'todas': [f['n'] for f in buenas]})
    json.dump(momentos, open(out + '/grupos.json', 'w'))
    for k in range(0, len(momentos), 36):
        items = [(str(m['id']), f"{out}/mini/{m['base']}", f"{m['dia'][6:]}/{m['dia'][4:6]} {m['hora'][:2]}:{m['hora'][2:4]}")
                 for m in momentos[k:k + 36]]
        hoja(items, f'{out}/hojas/h{k // 36 + 1:02d}.jpg', '')
    desc = {}
    for f in filas:
        if f['descarte']: desc[f['descarte']] = desc.get(f['descarte'], 0) + 1
    otros = [n for n in z.namelist() if not n.lower().endswith(('.jpg', '.jpeg')) and not n.endswith('/')]
    print(json.dumps({'fotos': len(filas), 'descartadas_solas': desc, 'momentos': len(momentos),
                      'hojas': (len(momentos) + 35) // 36, 'otros_archivos': len(otros),
                      'dias': sorted({f['dia'] for f in filas})}, ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

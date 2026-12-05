"""Informe fotográfico · paso 2 (opcional): todas las fotos de unos momentos, para elegir la mejor de cada uno.

Uso: python -I detalle.py <carpeta_de_trabajo> <ids de momentos separados por coma> [nombre]
     python -I detalle.py <carpeta_de_trabajo> --grande <lista.json> [nombre]
Con ids: hoja con cada foto rotulada «momento-n» (p. ej. 187-2), que es como se pide en seleccion.json.
Con --grande y un JSON {"op": [...], "post": [...]}: hojas grandes (16 por hoja) de lo ya elegido, para revisar
novedades y repetidas antes de armar.
"""
import sys, os, json
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # con python -I no se agrega solo
from preparar import hoja

sys.stdout.reconfigure(encoding='utf-8')


def resolver(momentos, ref):
    """3 → la mejor del momento 3; "3-2" → la segunda foto del momento 3; "x.jpg" → esa foto"""
    por_id = {m['id']: m for m in momentos}
    if isinstance(ref, str) and ref.isdigit(): ref = int(ref)
    if isinstance(ref, int):
        if ref not in por_id: raise SystemExit(f'No existe el momento {ref} (hay {len(momentos)}).')
        return por_id[ref]['n']
    if isinstance(ref, str) and '-' in ref and ref.replace('-', '').isdigit():
        g, k = (int(x) for x in ref.split('-'))
        if g not in por_id or not 1 <= k <= len(por_id[g]['todas']):
            raise SystemExit(f'No existe la foto {ref}: el momento {g} tiene {len(por_id.get(g, {}).get("todas", []))} fotos.')
        return por_id[g]['todas'][k - 1]
    return ref


def grandes(out, lista, nombre):
    momentos = json.load(open(out + '/grupos.json'))
    f = ImageFont.truetype('arialbd.ttf', 30); hechas = []
    for clave in ('op', 'post'):
        refs = lista.get(clave, [])
        for k in range(0, len(refs), 16):
            W, H, C = 450, 338, 4; parte = refs[k:k + 16]
            img = Image.new('RGB', (C * W, ((len(parte) + C - 1) // C) * H), 'white'); d = ImageDraw.Draw(img)
            for j, ref in enumerate(parte):
                n = resolver(momentos, ref)
                im = Image.open(f"{out}/mini/{os.path.basename(n)}"); im.thumbnail((W - 4, H - 4))
                X, Y = (j % C) * W, (j // C) * H; img.paste(im, (X + 2, Y + 2))
                txt = str(ref); d.rectangle([X + 2, Y + 2, X + 10 + 18 * len(txt), Y + 38], fill='yellow'); d.text((X + 6, Y + 4), txt, fill='black', font=f)
            ruta = f'{out}/hojas/{nombre}_{clave}{k // 16 + 1}.jpg'; img.save(ruta, quality=80); hechas.append(ruta)
    print('\n'.join(hechas))


def main(out, ids, nombre):
    momentos = {m['id']: m for m in json.load(open(out + '/grupos.json'))}
    items = []
    for i in ids:
        for k, n in enumerate(momentos[i]['todas'], 1):
            items.append((f'{i}-{k}', f"{out}/mini/{os.path.basename(n)}", ''))
    hechas = []
    for k in range(0, len(items), 36):
        ruta = f'{out}/hojas/{nombre}{k // 36 + 1}.jpg'; hoja(items[k:k + 36], ruta, '', color='cyan'); hechas.append(ruta)
    print(len(items), 'fotos'); print('\n'.join(hechas))


if __name__ == '__main__':
    if sys.argv[2] == '--grande':
        grandes(sys.argv[1], json.load(open(sys.argv[3], encoding='utf-8')), sys.argv[4] if len(sys.argv) > 4 else 'revision')
    else:
        main(sys.argv[1], [int(x) for x in sys.argv[2].split(',') if x.strip()], sys.argv[3] if len(sys.argv) > 3 else 'detalle')

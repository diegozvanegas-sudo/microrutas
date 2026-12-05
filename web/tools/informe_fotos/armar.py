"""Informe fotográfico · paso 3: carpetas con las fotos elegidas y el PDF con la plantilla del informe.

Uso: python -I armar.py <fotos.zip> <carpeta_de_trabajo> <seleccion.json> <carpeta_salida> <plantilla.pdf> <fecha dd/mm/aaaa> <nombre.pdf>
seleccion.json: {"op": [...], "post": [...]} con momentos (3), fotos de un momento ("3-2") o nombres de archivo.
La plantilla es un informe anterior: de su página 1 sale la portada (se cambia solo la fecha) y de la última,
la hoja membreteada en blanco. Cada sección va en una tabla de 2 columnas y 3 filas (la primera página, 2 filas
debajo del título). Las fotos se guardan en tamaño original en «1 Durante la operacion» y «2 Posoperacion»,
numeradas en el orden del PDF. No borra nada: si la carpeta de salida ya existe, se detiene.
"""
import sys, os, io, json, zipfile
import pymupdf as fitz
from PIL import Image, ImageOps
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # con python -I no se agrega solo
from detalle import resolver

sys.stdout.reconfigure(encoding='utf-8')
ARIAL, ARIAL_B = 'C:/Windows/Fonts/arial.ttf', 'C:/Windows/Fonts/arialbd.ttf'
X = (56, 284, 510)          # bordes de la tabla (puntos), como en la plantilla
ALTO_FILA, FOTO = 176, (216, 162)


def jpg(z, n):
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(z.read(n)))).convert('RGB')
    im.thumbnail((720, 720)); b = io.BytesIO(); im.save(b, 'JPEG', quality=68, optimize=True); return b.getvalue()


def paginas(lista, primera):
    """reparte las fotos: 4 en la primera página (debajo del encabezado) y 6 en las demás"""
    out, k = [], 0
    while k < len(lista):
        c = 4 if primera and not out else 6
        out.append(lista[k:k + c]); k += c
    return out


def pagina(doc, tpl, z, titulo, fotos, encabezado):
    doc.insert_pdf(tpl, from_page=tpl.page_count - 1, to_page=tpl.page_count - 1)
    p = doc[-1]
    top = 98
    if encabezado:
        p.insert_textbox(fitz.Rect(56, 128, 510, 146), 'REGISTRO FOTOGRÁFICO SERVICIO DE CORTE DE CÉSPED', fontname='arb', fontfile=ARIAL_B, fontsize=12, align=1)
        p.insert_textbox(fitz.Rect(56, 156, 510, 174), 'Contratista: PRECOODES', fontname='arb', fontfile=ARIAL_B, fontsize=12, align=1)
        top = 196
    filas = (len(fotos) + 1) // 2
    p.draw_rect(fitz.Rect(56, top, 510, top + 23), color=(0, 0, 0), fill=(0.85, 0.85, 0.85), width=0.75)
    p.insert_textbox(fitz.Rect(56, top + 4, 510, top + 22), titulo, fontname='arb', fontfile=ARIAL_B, fontsize=12, align=1)
    y0 = top + 23
    for r in range(filas + 1): p.draw_line((56, y0 + r * ALTO_FILA), (510, y0 + r * ALTO_FILA), width=0.75)
    for x in X: p.draw_line((x, y0), (x, y0 + filas * ALTO_FILA), width=0.75)
    for i, n in enumerate(fotos):
        cx, cy = X[i % 2], y0 + (i // 2) * ALTO_FILA
        p.insert_image(fitz.Rect(cx + 8, cy + 7, cx + 8 + FOTO[0], cy + 7 + FOTO[1]), stream=jpg(z, n), keep_proportion=True)


def main(zp, trabajo, sel, salida, plantilla, fecha, nombre):
    if os.path.exists(salida):
        sys.exit(f'Ya existe {salida}: use otro nombre de carpeta (no se sobrescribe ni se borra nada).')
    momentos = json.load(open(trabajo + '/grupos.json'))
    s = json.load(open(sel, encoding='utf-8'))
    z = zipfile.ZipFile(zp)
    secciones = []
    for clave, carpeta, titulo in (('op', '1 Durante la operacion', 'REGISTRO FOTOGRÁFICO OPERACIÓN'),
                                   ('post', '2 Posoperacion', 'REGISTRO FOTOGRÁFICO POSOPERACIÓN')):
        lista = sorted(dict.fromkeys(resolver(momentos, r) for r in s.get(clave, [])), key=os.path.basename)
        secciones.append((carpeta, titulo, lista))
    todas = [n for _, _, l in secciones for n in l]
    if len(set(todas)) != len(todas): sys.exit('Hay fotos repetidas entre operación y posoperación.')

    for carpeta, _, lista in secciones:
        os.makedirs(os.path.join(salida, carpeta))
        for i, n in enumerate(lista, 1):
            with open(os.path.join(salida, carpeta, f'{i:02d}_{os.path.basename(n)}'), 'wb') as fh: fh.write(z.read(n))

    tpl = fitz.open(plantilla); doc = fitz.open()
    doc.insert_pdf(tpl, from_page=0, to_page=0)
    portada = doc[0]   # la fecha de la portada está dentro de una imagen: se tapa y se escribe encima
    portada.draw_rect(fitz.Rect(180, 698, 430, 718), color=None, fill=(1, 1, 1))
    portada.insert_textbox(fitz.Rect(150, 700, 460, 720), 'MEDELLÍN, ' + fecha, fontname='ar', fontfile=ARIAL, fontsize=10.5, align=1)
    for k, (carpeta, titulo, lista) in enumerate(secciones):
        for j, fotos in enumerate(paginas(lista, k == 0)):
            pagina(doc, tpl, z, titulo, fotos, k == 0 and j == 0)
    ruta = os.path.join(salida, nombre)
    doc.save(ruta, garbage=4, deflate=True)
    print(json.dumps({'operacion': len(secciones[0][2]), 'posoperacion': len(secciones[1][2]), 'paginas': doc.page_count,
                      'mb': round(os.path.getsize(ruta) / 1e6, 1), 'pdf': ruta}, ensure_ascii=False))


if __name__ == '__main__':
    main(*sys.argv[1:8])

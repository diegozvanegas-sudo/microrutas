"""Recorrido más corto por las vías principales y los puntos críticos de cada zona (🚶 Tramos a revisar, menú Aseo).

    python -I tools/recorridos_zonas.py <salida.sql> [<salida.json>]      (desde web/)
    python -I tools/recorridos_zonas.py <salida.sql> <salida.json> --base <base.json>   (vías y 📍 puntos de esas zonas desde la Base)

Por zona: cada vía de VIAS se busca en las calles de OpenStreetMap (tools/.cache_osm_vias.json, la misma de
ajustar_a_calles.py) por su nombre o su otro nombre (alt_name: «Avenida Oriental» es la Carrera 46), dentro del polígono
de la zona (capa_zonas.js). Se recorre de punta a punta por esa misma calle. Los puntos críticos (capa_puntos_criticos.js)
que quedan a menos de CERCA_M de una vía se pasan al recorrerla; los demás son paradas. El orden que menos recorre se
busca por la red de calles respetando los sentidos únicos (oneway), con vecino más cercano y mejoras locales.
Si el recorrido pasa de MAX_KM se parte en varios tramos. Los eventos del Plan Choque van como tramos aparte.
Escribe un SQL para pegar en el editor de Supabase: las vías en base_info (solo las que falten) y los tramos en
tramos_revisar (id fijo 'rz:…': correrlo otra vez actualiza, no duplica). Nada de esto cambia la app.
"""
import json, os, sys, heapq, math, unicodedata, re
import numpy as np
from shapely.geometry import Polygon, LineString, Point, shape

AQUI = os.path.dirname(os.path.abspath(__file__))
DATOS = os.path.join(AQUI, '..', 'public', 'data', 'rapido')
CACHE = os.path.join(AQUI, '.cache_osm_vias.json')
LAT0, LNG0 = 6.25, -75.57
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110574
CERCA_M = 70.0       # un punto crítico a menos de esto de la vía se ve al pasar por ella
BORDE_M = 120.0      # la vía se busca dentro de la zona y hasta esto afuera (las vías que hacen de límite)
MAX_KM = 16.0
FUERA_M = 1500.0     # una vía de la lista que no pasa por la zona se busca hasta esto afuera        # más que esto se parte en tramos
NO_RUTA = {'footway', 'pedestrian', 'steps', 'path', 'cycleway'}
MAX_TEXTO = 600

def cra(n): return ['Carrera ' + n, 'Avenida Carrera ' + n]
def cll(n): return ['Calle ' + n, 'Avenida Calle ' + n]
SJ = ['Avenida San Juan', 'San Juan']
REG = ['Avenida Regional']
POB = ['Avenida El Poblado', 'Carrera 43A']
COL = ['Avenida Colombia'] + ['Calle 50', 'Avenida Calle 50']
# (como sale en el reporte y en la Base, [nombres en OSM], (desde, hasta) o None). Sin nombres = no está en OSM (solo texto).
VIAS = {
    '1': [('Avenida Regional', REG, None), ('Carabobo (Carrera 52)', ['Carabobo'] + cra('52'), None), ('Carrera 59', cra('59'), None),
          ('Barranquilla (Calle 67)', ['Barranquilla'] + cll('67'), None), ('Calle 51A', cll('51A'), None),
          ('Bolívar (Carrera 51)', ['Bolivar'] + cra('51'), None), ('Calle 92', cll('92'), None), ('Sector Aranjuez', [], None),
          ('Jardín Botánico', [], None)],
    '2': [('Autopista Norte (entre Solla y la Calle 104)', ['Autopista Norte'], None), ('Carrera 65', cra('65'), None), ('Carrera 68', cra('68'), None),
          ('Avenida Paralela', [], None), ('Calle 104', cll('104'), None), ('Avenida 80', ['Avenida 80'], None), ('Carrera 67', cra('67'), None),
          ('Avenida Regional', REG, None), ('La Iguana', [], None), ('Rotonda del Caribe', [], None),
          ('Calle 98', cll('98'), None), ('Calle 107A', cll('107A'), None), ('Carrera 76', cra('76'), None), ('Carrera 83D', cra('83D'), None),
          ('Carrera 88', cra('88'), None), ('Calle 76DA', cll('76DA'), None), ('Calle 73', cll('73'), None), ('Carrera 78', cra('78'), None),
          ('Carrera 80', cra('80'), None), ('Calle 96B', cll('96B'), None), ('Carrera 95C', cra('95C'), None), ('Calle 100G', cll('100G'), None),
          ('Calle 101', cll('101'), None), ('Calle 102B', cll('102B'), None), ('Carrera 78A', cra('78A'), None), ('Carrera 82D', cra('82D'), None),
          ('Carrera 67C', cra('67C'), None)],
    '3': [('Calle 45', cll('45'), None), ('Ayacucho (Calle 49)', ['Ayacucho', 'Avenida Ayacucho'] + cll('49'), None),
          ('Bomboná (Calle 47)', ['Bombona'] + cll('47'), None), ('Calle 60', cll('60'), None), ('Calle 50', cll('50'), None),
          ('Calle 51', cll('51'), None), ('Calle 52', cll('52'), None), ('Vía Santa Elena (Las Mellizas)', ['Via Santa Elena'], None),
          ('Vía Caicedo', [], None), ('Zona Rosa de Buenos Aires', [], None), ('Parque San Ignacio', [], None),
          ('Avenida Oriental', ['Avenida Oriental'], None), ('Carrera 47', cra('47'), None), ('Calle 59', cll('59'), None),
          ('Avenida Colombia', COL, None)],
    '4': [('Avenida San Juan', SJ, None), ('Avenida Colombia', COL, None), ('Carrera 70 (de San Juan al Estadio)', cra('70'), (SJ, COL + cll('50'))),
          ('Avenida 80', ['Avenida 80'], None), ('Carrera 74 (Obelisco)', cra('74'), None), ('Avenida Bolivariana', ['Avenida Bolivariana'], None),
          ('Circular 1', ['Circular 1'], None), ('Avenida 33', ['Avenida 33'], None), ('Avenida Nutibara', ['Avenida Nutibara'], None),
          ('Calle 47 (canalización)', cll('47'), None), ('Calle 48 (canalización)', cll('48'), None), ('Calle 35', cll('35'), None),
          ('Carrera 97', cra('97'), None), ('Periferia del Velódromo', [], None), ('Autopista Norte', ['Autopista Norte'], None)],
    '5': [('Avenida El Poblado (Carrera 43A)', POB, None), ('Avenida Las Vegas', ['Avenida Las Vegas'], None), ('Avenida Regional sur', REG, None),
          ('Calle 10', cll('10'), None), ('Calle 33', cll('33'), None), ('Calle 37', cll('37'), None), ('Avenida San Juan', SJ, None),
          ('Puente de la 4 Sur', [], None), ('Parque Lleras', [], None), ('Provenza', [], None), ('Parque El Poblado', [], None),
          ('Parque La Presidenta', [], None)],
    '6': [('Carrera 70 (de la 26B a la Bolivariana)', cra('70'), (cll('26B'), ['Avenida Bolivariana'])), ('Avenida 80', ['Avenida 80'], None),
          ('Carrera 76 (de la Calle 9 a la 30)', cra('76'), (cll('9'), cll('30'))), ('Calle 30', cll('30'), None),
          ('Avenida Guayabal', ['Avenida Guayabal'], None), ('Calle 1', cll('1'), None), ('Vía principal de Belén Rincón', [], None),
          ('De Arkadia a La Aguacatala', [], None), ('Parque de Belén', [], None), ('Avenida El Poblado', POB, None),
          ('Avenida 33', ['Avenida 33'], None), ('Carrera 80', cra('80'), None)],
    '7': [('Bolívar (Carrera 51)', ['Bolivar'] + cra('51'), None), ('Parque Berrío', [], None),
          ('Carabobo (Carrera 52, costados oriental y occidental)', ['Carabobo'] + cra('52'), None), ('Barbacoas', [], None),
          ('Parque Bolívar', [], None), ('La Playa (Calle 51)', ['Avenida La Playa'], None), ('Avenida Oriental', ['Avenida Oriental'], None),
          ('Maturín con Colombia', [], None), ('Avenida Regional (Calles 50 a 57)', REG, (COL + cll('50'), cll('57'))),
          ('Avenida Ferrocarril', ['Avenida del Ferrocarril', 'Avenida Ferrocarril'], None), ('Puente de la Calle 44', [], None),
          ('Puente de Barranquilla', [], None), ('Avenida San Juan', SJ, None), ('Sector Chagualo', [], None),
          ('Avenida 33', ['Avenida 33'], None), ('Barranquilla (Calle 67)', ['Barranquilla'], None)],
}
# Sitios que se ubican por el lote que los nombra (centro del polígono de zonas verdes): zona → [(texto, regex en la descripción)]
LUGARES = {
    '1': [('Universidad de Antioquia y Parque Norte', r'entrada al parque norte'), ('Moravia', r'parque infantil y gimnasio al aire libre en barrio moravia')],
    '2': [('Parque Juanes de la Paz', r'parque juanes de la paz')],
    '3': [('Parque La Milagrosa', r'la milagrosa'), ('Villahermosa', r'villa ?hermosa'), ('Parque La Ladera', r'dentro del parque la ladera')],
    '7': [('Plaza Botero', r'parque plaza botero'), ('Glorieta de la Minorista', r'glorieta la minorista')],
}
# Eventos del Plan Choque: (zona, texto, [nombres en OSM], [desde, hasta] como nombres de las calles que la cruzan, o None)
EVENTOS = [
    ('4', 'Plan Choque · Evento 1: Quebrada La Hueso (Pela Hueso)', ['Los Huesos', 'Avenida Los Huesos'], None),
    ('4', 'Plan Choque · Evento 2: Quebrada La Hueso, de la Cra 70 a la Cra 80', [], None),
    ('4', 'Plan Choque · Evento 3: Circular 1, de la Cra 74 a la Cra 66B', ['Circular 1'], (cra('74'), cra('66B'))),
    ('5', 'Plan Choque · Evento 1: Av El Poblado, de la Cll 29 a la Cll 33', ['Avenida El Poblado', 'Carrera 43A'], (cll('29'), cll('33'))),
    ('5', 'Plan Choque · Evento 2: Av Regional sur-norte, de la Cll 10 a la Cll 33', ['Avenida Regional'], (cll('10'), cll('33'))),
    ('6', 'Plan Choque · Evento 1: Quebrada La Guayabala', [], None),
]


def sin_tilde(s): return unicodedata.normalize('NFD', s or '').encode('ascii', 'ignore').decode().lower().strip()
def a_m(lat, lon): return ((lon - LNG0) * KX, (lat - LAT0) * KY)
def a_ll(x, y): return (LAT0 + y / KY, LNG0 + x / KX)


def leer_capa(nombre):
    t = open(os.path.join(DATOS, 'capa_%s.js' % nombre), encoding='utf-8').read()
    return json.loads(t[t.index(',') + 1:t.rindex(')')])


def dec(g):
    out, x, y = [], 0, 0
    for k in range(0, len(g), 2): x += g[k]; y += g[k + 1]; out.append(a_m(y / 1e6, x / 1e6))
    return out


def nombres_de(tags):
    out = set()
    for k in ('name', 'alt_name', 'old_name', 'official_name'):
        for v in (tags.get(k) or '').split(';'):
            if v.strip(): out.add(sin_tilde(v))
    return out


class Red:
    """Calles de OSM en metros: nodos, aristas dirigidas (respeta oneway) y nombres de cada arista."""
    def __init__(self, ways, caja):
        x0, y0, x1, y1 = caja
        self.ids, self.pos, self.ady, self.aristas = {}, [], [], []
        for w in ways:
            t = w['tags']
            if t.get('highway') in NO_RUTA: continue
            g = w.get('geometry') or []
            pts = [a_m(p['lat'], p['lon']) for p in g]
            if len(pts) < 2 or not any(x0 <= x <= x1 and y0 <= y <= y1 for x, y in pts): continue
            ow = t.get('oneway')
            ida, vuelta = ow != '-1', ow not in ('yes', 'true', '1', '-1') and t.get('junction') != 'roundabout'
            if ow == '-1': ida, vuelta = False, True
            nom = nombres_de(t)
            for k in range(len(g) - 1):
                a, b = self.nodo((g[k]['lat'], g[k]['lon']), pts[k]), self.nodo((g[k + 1]['lat'], g[k + 1]['lon']), pts[k + 1])
                L = math.dist(pts[k], pts[k + 1])
                e = len(self.aristas); self.aristas.append((a, b, L, nom))
                if ida: self.ady[a].append((b, L, e))
                if vuelta: self.ady[b].append((a, L, e))
        self.P = np.array(self.pos)
        # Solo sirven los nodos desde los que se puede ir y volver al resto de la red (sin calles sueltas ni sin salida
        # por los sentidos únicos): la parte fuertemente conexa que contiene el nodo con más calles cerca del centro
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        centro = int(np.argmin(np.hypot(self.P[:, 0] - cx, self.P[:, 1] - cy) - 50 * np.array([len(a) for a in self.ady])))
        inv = [[] for _ in self.ady]
        for u, l in enumerate(self.ady):
            for v, _, _ in l: inv[v].append(u)
        def alcanza(ady, s, sig):
            vis = np.zeros(len(ady), bool); vis[s] = True; pila = [s]
            while pila:
                u = pila.pop()
                for v in sig(ady[u]):
                    if not vis[v]: vis[v] = True; pila.append(v)
            return vis
        self.ok = alcanza(self.ady, centro, lambda l: (v for v, _, _ in l)) & alcanza(inv, centro, lambda l: l)

    def nodo(self, clave, xy):
        i = self.ids.get(clave)
        if i is None:
            i = self.ids[clave] = len(self.pos); self.pos.append(xy); self.ady.append([])
        return i

    def cercano(self, xy, vale=None):
        d = np.hypot(self.P[:, 0] - xy[0], self.P[:, 1] - xy[1])
        d = np.where(self.ok if vale is None else (vale & self.ok), d, np.inf)
        return int(np.argmin(d))

    def dijkstra(self, s, peso=None, hasta=None):
        dist, prev, h = {s: 0.0}, {}, [(0.0, s)]
        while h:
            d, u = heapq.heappop(h)
            if d > dist.get(u, 1e18): continue
            if u == hasta: break
            for v, L, e in self.ady[u]:
                nd = d + (peso(e, L) if peso else L)
                if nd < dist.get(v, 1e18): dist[v] = nd; prev[v] = (u, e); heapq.heappush(h, (nd, v))
        return dist, prev

    def camino(self, prev, s, t):
        nodos, largo = [t], 0.0
        while nodos[-1] != s:
            u, e = prev[nodos[-1]]; largo += self.aristas[e][2]; nodos.append(u)
        return nodos[::-1], largo


def aristas_de(red, nombres, area):
    """Aristas de la red con alguno de esos nombres y dentro del área (polígono en metros)."""
    quiero = {sin_tilde(n) for n in nombres}
    out = []
    for e, (a, b, L, nom) in enumerate(red.aristas):
        if nom & quiero and (area is None or area.intersects(LineString([red.pos[a], red.pos[b]]))): out.append(e)
    return out


def extremos(red, es):
    """Las dos puntas de la vía: los nodos más alejados a lo largo de su eje principal."""
    nodos = sorted({n for e in es for n in red.aristas[e][:2] if red.ok[n]})
    if len(nodos) < 2: return None, None
    P = red.P[nodos]
    c = P - P.mean(axis=0)
    eje = np.linalg.svd(c, full_matrices=False)[2][0]
    t = c @ eje
    return nodos[int(np.argmin(t))], nodos[int(np.argmax(t))]


def por_la_via(red, es, s, t):
    """Camino de s a t que va por la vía (sus aristas cuestan la quinta parte); None si no hay."""
    propias = set(es)
    dist, prev = red.dijkstra(s, peso=lambda e, L: L * (0.2 if e in propias else 1.0), hasta=t)
    if t not in dist: return None
    return red.camino(prev, s, t)


def recorte(red, es, desde, hasta):
    """Parte de la vía entre las calles que la cruzan (desde, hasta): sus puntas más cercanas a esos cruces."""
    nodos = {n for e in es for n in red.aristas[e][:2] if red.ok[n]}
    def cruce(nombres):
        otros = {n for e in aristas_de(red, nombres, None) for n in red.aristas[e][:2]}
        comun = nodos & otros
        if comun: return min(comun)
        if not otros: return None
        O = red.P[sorted(otros)]; best = None
        for n in nodos:
            d = np.min(np.hypot(O[:, 0] - red.pos[n][0], O[:, 1] - red.pos[n][1]))
            if best is None or d < best[0]: best = (d, n)
        return best[1] if best and best[0] < 250 else None
    return cruce(desde), cruce(hasta)


def ordenar(items, D):
    """items: lista de (inicio, fin, largo interno, ...) con dos sentidos para las vías. D[a][b] = metros por la red.
    Devuelve [(i, sentido)] con el menor total (camino abierto): vecino más cercano desde cada inicio + mejoras."""
    n = len(items)
    def pts(i, s): return (items[i]['ab'][s][0], items[i]['ab'][s][1])
    def d(a, b): return D.get(a, {}).get(b, 1e9)
    def total(sec):
        c = 0.0
        for k, (i, s) in enumerate(sec):
            c += items[i]['ab'][s][2]
            if k: c += d(pts(*sec[k - 1])[1], pts(i, s)[0])
        return c
    mejor = None
    for i0 in range(n):
        for s0 in range(len(items[i0]['ab'])):
            sec, libres = [(i0, s0)], set(range(n)) - {i0}
            while libres:
                fin = pts(*sec[-1])[1]
                sec.append(min(((j, s) for j in libres for s in range(len(items[j]['ab']))), key=lambda js: d(fin, pts(*js)[0])))
                libres.discard(sec[-1][0])
            c = total(sec)
            if mejor is None or c < mejor[0]: mejor = (c, sec)
    c, sec = mejor
    cambio = True
    while cambio:
        cambio = False
        for k in range(n):                      # sacar uno y ponerlo donde y en el sentido que menos cueste
            uno, resto = sec[k], sec[:k] + sec[k + 1:]
            for p in range(n):
                for s in range(len(items[uno[0]]['ab'])):
                    prueba = resto[:p] + [(uno[0], s)] + resto[p:]
                    tc = total(prueba)
                    if tc < c - 1: c, sec, cambio = tc, prueba, True
        for a in range(n - 1):                  # dar vuelta a un pedazo (cada vía en el otro sentido)
            for b in range(a + 1, n):
                mid = [(i, (1 - s) if len(items[i]['ab']) > 1 else s) for i, s in reversed(sec[a:b + 1])]
                prueba = sec[:a] + mid + sec[b + 1:]
                tc = total(prueba)
                if tc < c - 1: c, sec, cambio = tc, prueba, True
    return sec, c


def simplificar(pts, tol=4.0):
    if len(pts) < 3: return pts
    return list(LineString(pts).simplify(tol).coords)


def corto(nombre):
    s = nombre
    for a, b in (('Carrera ', 'Cra '), ('Calle ', 'Cll '), ('Avenida ', 'Av '), (' con carrera ', ' x Cra '), (' con calle ', ' x Cll '),
                 ('carrera ', 'Cra '), ('calle ', 'Cll ')):
        s = s.replace(a, b)
    return s


# Puntos estratégicos de la Base (📍, no son vías) con su ubicación en OpenStreetMap: texto → (lat, lon)
SITIOS = {
    'terminal del norte': (6.27865, -75.57078), 'hospital pablo tobon uribe': (6.27732, -75.57971),
    'florida parque comercial': (6.27229, -75.57704), 'parque juanes de la paz': (6.29237, -75.56867),
    'unidad deportiva rene higuita': (6.29763, -75.57149), 'tecnologico de antioquia': (6.2802, -75.58281),
    'cerro el volador': (6.26638, -75.58168), 'exito robledo': (6.2732, -75.59382), 'cancha la maracana': (6.293, -75.5763),
    'cai aures': (6.29109, -75.5925), 'estacion caribe': (6.27832, -75.56941), 'estacion tricentenario': (6.29031, -75.56471),
    'estacion acevedo': (6.2999, -75.55865),
}
# Otros nombres de la vía en la Base → nombres en OSM (sin tilde). Lo que no está aquí ni es «Calle/Carrera… N» es descripción.
ALIAS = {'carabobo': ['Carabobo'], 'avenida carabobo': ['Carabobo'], 'bolivar': ['Bolivar'], 'palace': ['Palace'],
         'venezuela': ['Venezuela'], 'barranquilla': ['Barranquilla'], 'avenida 80': ['Avenida 80'],
         'autopista norte': ['Autopista Norte'], 'av regional': REG, 'avenida regional': REG}


def norm_base(t):
    """Igual que NORM de la Base: sin «(aclaración)» al final y «Av» = «Avenida»."""
    return re.sub(r'^av\.?\s+', 'avenida ', re.sub(r'\s*\(.*\)$', '', sin_tilde(t)))


def vias_de_base(texto):
    """«Carrera 50 – Palacé» → [(texto, nombres)] con una sola vía; «Calle 73 – Calle 74» → dos vías; sin nombres = solo texto.
    Lo de entre paréntesis también se lee («Ayacucho (Calle 49)»); una «Avenida …» o «Vía …» sin número se busca por su nombre."""
    t2 = re.sub(r'\(([^)]*)\)', lambda m: ' – ' + m.group(1).split(',')[0], texto)
    partes = [p.strip() for p in re.split(r'\s+[–-]\s+', t2) if p.strip()]
    numeradas, otras = [], []
    for p in partes:
        m = re.match(r'^(avenida |av\.? )?(calle|carrera|transversal|diagonal|circular) (\d+[a-z]{0,2})$', sin_tilde(p))
        if m:
            tipo, n = m.group(2).capitalize(), m.group(3).upper()
            numeradas.append((p, [tipo + ' ' + n, 'Avenida ' + tipo + ' ' + n]))
        elif sin_tilde(p) in ALIAS: otras += ALIAS[sin_tilde(p)]
        elif re.match(r'^(avenida|autopista|via|circular) [a-z]', sin_tilde(p)): otras.append(p)
    if not numeradas: return [(texto, otras)]
    if len(numeradas) == 1: return [(texto, numeradas[0][1] + otras)]
    return [(p, noms) for p, noms in numeradas]


def leer_base(archivo):
    """Filas de base_info exportadas ({zona, texto, mensaje}) → VIAS y LUGARES de esas zonas. Si el texto ya está en VIAS
    (misma vía, aunque diga «Av» o tenga aclaración), se usan sus nombres y su rango; los sitios de LUGARES no van como vía."""
    vias, lugares, sin_sitio = {}, {}, []
    for f in json.load(open(archivo, encoding='utf-8')):
        z, t = f['zona'], f['texto']
        conocida = [v for v in VIAS.get(z, []) if norm_base(v[0]) == norm_base(t)]
        if any(norm_base(x[0]) == norm_base(t) for x in LUGARES.get(z, [])): continue
        if conocida and not (f.get('mensaje') or '').startswith('📍'):
            vias.setdefault(z, []).append((t, conocida[0][1], conocida[0][2])); continue
        if (f.get('mensaje') or '').startswith('📍'):
            c = SITIOS.get(sin_tilde(re.split(r'\s+[–-]\s+', t)[0]))
            if c: lugares.setdefault(z, []).append((t, c))
            else: sin_sitio.append((z, t))
            continue
        for txt, noms in vias_de_base(t): vias.setdefault(z, []).append((txt, noms, None))
    return vias, lugares, sin_sitio


def marca(p): return '📍 ' if p.get('lugar') else '🗑 '


def lugar(verdes, z, rx):
    """[lat, lon] del centro del primer lote de la zona cuya descripción cumple rx (o de cualquier zona)."""
    r = re.compile(rx, re.I)
    for solo in (True, False):
        for f in verdes:
            pr = f['properties']
            if solo and not str(pr.get('Microruta') or '').startswith('Z%sCC' % z): continue
            if r.search((pr.get('Descripcio') or '') + ' ' + (pr.get('DIRECCION') or '')):
                c = shape({'type': f['geometry']['type'], 'coordinates': f['geometry']['coordinates']}).representative_point()
                return (c.y, c.x)
    return None


# Misma vía aunque una diga «Av» y otra «Avenida», o tenga una aclaración entre paréntesis: «Av Regional» = «Avenida Regional»,
# «Calle 48» = «Calle 48 (canalización)». Así no salen dos casillas para la misma vía en Revisión.
NORM = "regexp_replace(regexp_replace(lower(trim(%s)), '\\s*\\(.*\\)$', ''), '^av\\.?\\s+', 'avenida ')"


def sql_txt(s): return "'" + str(s).replace("'", "''") + "'"


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    args = sys.argv[1:]
    sin_sitio = []
    if '--base' in args:   # zonas cuyas vías y puntos se toman de la Base (export de base_info): reemplazan VIAS y LUGARES
        k = args.index('--base'); bv, bl, sin_sitio = leer_base(args[k + 1]); del args[k:k + 2]
        for z in bv: VIAS[z] = bv[z]; LUGARES[z] = [x for x in LUGARES.get(z, []) if z not in bl] + bl.get(z, [])
    salida = args[0]
    salida_json = args[1] if len(args) > 1 else None
    zonas = {i['n'].split()[-1]: Polygon(dec(i['g'][0][0])).buffer(0) for i in leer_capa('zonas')['items'] if i['n'].startswith('Zona')}
    criticos = {}
    for p in leer_capa('puntos_criticos')['items']:
        criticos.setdefault(p['z'].split()[-1], []).append(p)
    ways = json.load(open(CACHE, encoding='utf-8'))['elements']
    t = open(os.path.join(AQUI, '..', '..', 'datos', 'origen', 'zonasverdes__areas_zonas_verdes_2.js'), encoding='utf-8').read()
    verdes = json.loads(t[t.index('{'):t.rindex('}') + 1])['features']
    tramos, informe, base = [], [], []

    for z in sorted(VIAS):
        area = zonas[z].buffer(BORDE_M)
        x0, y0, x1, y1 = area.buffer(FUERA_M + 300).bounds
        red = Red(ways, (x0, y0, x1, y1))
        items, solo_texto = [], [t for zz, t in sin_sitio if zz == z]
        print('Zona %s: %d nodos de calle' % (z, len(red.pos)), flush=True)
        for k, (txt, noms, rango) in enumerate(VIAS[z]):
            base.append((z, txt, k + 1))
            es = aristas_de(red, noms, area) if noms else []
            if noms and not es:   # la vía no pasa por el polígono de la zona: se busca cerca
                es = aristas_de(red, noms, zonas[z].buffer(FUERA_M))
                if es: informe.append('  Zona %s: «%s» está fuera del polígono de la zona (a menos de %.1f km); se incluyó' % (z, txt, FUERA_M / 1000))
            if not es: solo_texto.append(txt); continue
            if any('plaza' in n for e in es for n in red.aristas[e][3]) or sum(red.aristas[e][2] for e in es) < 60:   # un sitio, no una vía
                n = red.aristas[es[0]][0]; items.append({'txt': txt, 'tipo': 'lugar', 'ab': [(n, n, 0.0, [n])]}); continue
            a, b = extremos(red, es)
            if a is None: solo_texto.append(txt); continue
            if rango:
                ra, rb = recorte(red, es, *rango)
                if ra is not None and rb is not None and ra != rb: a, b = ra, rb
                else: informe.append('  Zona %s: no se ubicaron los cruces de «%s»; va toda la vía dentro de la zona' % (z, txt))
            ab = []
            for s, t in ((a, b), (b, a)):
                r = por_la_via(red, es, s, t)
                if r: ab.append((s, t, r[1], r[0]))
            if not ab: solo_texto.append(txt); continue
            items.append({'txt': txt, 'tipo': 'via', 'ab': ab})
        # puntos críticos: los que quedan junto a una vía se ven al pasar; los demás son paradas
        lineas_via = [(it, LineString([red.pos[n] for n in it['ab'][0][3]])) for it in items if it['tipo'] == 'via' and len(it['ab'][0][3]) > 1]
        sitios = []
        for k, (txt, rx) in enumerate(LUGARES.get(z, [])):
            base.append((z, txt, len(VIAS[z]) + k + 1))
            c = rx if isinstance(rx, tuple) else lugar(verdes, z, rx)
            if c: sitios.append({'n': txt, 'g': [round(c[1] * 1e6), round(c[0] * 1e6)], 'lugar': True})
            else: solo_texto.append(txt)
        for p in criticos.get(z, []) + sitios:
            xy = a_m(p['g'][1] / 1e6, p['g'][0] / 1e6)
            cerca = [(L.distance(Point(xy)), it) for it, L in lineas_via]
            cerca = [c for c in cerca if c[0] <= CERCA_M]
            if cerca:
                it = min(cerca, key=lambda c: c[0])[1]; it.setdefault('pasa', []).append(p); continue
            n = red.cercano(xy)
            if math.dist(red.pos[n], xy) > 150: informe.append('  Zona %s: «%s» queda a %d m de la calle más cercana' % (z, p['n'], math.dist(red.pos[n], xy)))
            items.append({'txt': p['n'], 'tipo': 'punto', 'p': p, 'ab': [(n, n, 0.0, [n])]})
        # distancias por la red entre las puntas
        puntas = sorted({x for it in items for s in it['ab'] for x in s[:2]})
        D, prevs = {}, {}
        for u in puntas:
            dist, prev = red.dijkstra(u)
            D[u] = {v: dist[v] for v in puntas if v in dist}; prevs[u] = prev
        sec, total = ordenar(items, D)
        # partir en tramos de hasta MAX_KM
        partes, actual, km = [], [], 0.0
        for k, (i, s) in enumerate(sec):
            paso = items[i]['ab'][s][2] + (D[items[sec[k - 1][0]]['ab'][sec[k - 1][1]][1]].get(items[i]['ab'][s][0], 0) if k else 0)
            if actual and km + paso > MAX_KM * 1000: partes.append(actual); actual, km = [], 0.0; paso = items[i]['ab'][s][2]
            actual.append((i, s)); km += paso
        if actual: partes.append(actual)
        if len(partes) > 1 and all(items[i]['tipo'] != 'via' for i, s in partes[-1]): partes[-2] += partes.pop()   # sin vías: va con el anterior
        for np_, parte in enumerate(partes):
            nodos, largo, puntos, pasos = [], 0.0, [], []
            for k, (i, s) in enumerate(parte):
                it, (ini, fin, L, camino) = items[i], items[i]['ab'][s]
                if k:
                    prev_fin = items[parte[k - 1][0]]['ab'][parte[k - 1][1]][1]
                    if ini in prevs[prev_fin] or ini == prev_fin:
                        if ini != prev_fin: c, l2 = red.camino(prevs[prev_fin], prev_fin, ini); nodos += c; largo += l2
                    else: informe.append('  Zona %s: sin camino por calles hasta «%s» (queda un salto recto)' % (z, it['txt']))
                nodos += camino; largo += L
                if it['tipo'] == 'via':
                    pasos.append(it['txt'] + (' (' + ', '.join(marca(p) + corto(p['n']) for p in it['pasa']) + ')' if it.get('pasa') else ''))
                    for p in it.get('pasa', []): puntos.append(p)
                elif it['tipo'] == 'punto':
                    pasos.append(marca(it['p']) + corto(it['txt'])); puntos.append(it['p'])
                else:
                    pasos.append(it['txt'])
            if np_ == len(partes) - 1 and solo_texto: pasos.append('sin dibujo: ' + ', '.join(solo_texto))
            linea = [a_ll(*xy) for xy in simplificar([red.pos[n] for n in nodos])]
            parte_txt = ' (%d de %d)' % (np_ + 1, len(partes)) if len(partes) > 1 else ''
            cab = 'Recorrido Zona %s%s · %.1f km: ' % (z, parte_txt, largo / 1000)
            texto = cab + ' → '.join(pasos)
            if len(texto) > MAX_TEXTO:   # sin los puntos que se ven en las vías (quedan en la nota)
                texto = cab + ' → '.join(re.sub(r' \((🗑|📍) [^)]*\)', '', x) for x in pasos)
            texto = texto[:MAX_TEXTO]
            crit = [p for p in puntos if not p.get('lugar')]
            nota = ('Orden más corto por las calles (respeta los sentidos únicos de OpenStreetMap). %d puntos críticos: ' % len(crit)
                    + '; '.join(corto(p['n']) for p in crit))[:1000]
            geo = {'lineas': [[[round(a, 6), round(b, 6)] for a, b in linea]],
                   'puntos': [[round(p['g'][1] / 1e6, 6), round(p['g'][0] / 1e6, 6)] for p in puntos][:50]}
            tramos.append({'id': 'rz:z%s-%d' % (z, np_ + 1), 'zona': 'Zona ' + z, 'tipo': 'recorrido', 'tramo': texto, 'nota': nota, 'geo': geo})
            informe.append('Zona %s%s: %.1f km, %d vías, %d puntos críticos, %d puntos de línea, %d caracteres' % (
                z, parte_txt, largo / 1000, sum(1 for i, s in parte if items[i]['tipo'] == 'via'), len(puntos), len(linea), len(texto)))
        if solo_texto: informe.append('  Zona %s sin dibujo (no está en OSM o no pasa por la zona): %s' % (z, ', '.join(solo_texto)))

    # eventos del Plan Choque
    for k, (z, txt, noms, tramo) in enumerate(EVENTOS):
        geo, nota = None, 'Plan Choque.'
        if noms:
            area = zonas[z].buffer(800)
            x0, y0, x1, y1 = area.buffer(600).bounds
            red = Red(ways, (x0, y0, x1, y1))
            es = aristas_de(red, noms, area)
            if es:
                a, b = recorte(red, es, *tramo) if tramo else extremos(red, es)
                if a is None or b is None: a, b = extremos(red, es); nota += ' No se ubicaron los cruces: se dibujó toda la vía, ajustarla en el mapa.'
                r = por_la_via(red, es, a, b) or por_la_via(red, es, b, a)
                if r:
                    linea = [a_ll(*xy) for xy in simplificar([red.pos[n] for n in r[0]])]
                    geo = {'lineas': [[[round(x, 6), round(y, 6)] for x, y in linea]], 'auto': True}
                    txt2 = '%s · %.1f km' % (txt, r[1] / 1000)
                    informe.append('%s (Zona %s): %.1f km' % (txt, z, r[1] / 1000))
        if geo is None:
            informe.append('%s (Zona %s): sin dibujo, dibujarlo en el Mapa rápido' % (txt, z)); txt2 = txt
        if 'Hueso' in txt and geo: nota += ' Dibujado por la Calle 41 (Av. Los Huesos), que va junto a la quebrada.'
        tramos.append({'id': 'rz:ev-z%s-%d' % (z, k + 1), 'zona': 'Zona ' + z, 'tipo': 'evento', 'tramo': txt2[:MAX_TEXTO], 'nota': nota, 'geo': geo})

    out = ['-- Recorridos por zona y vías principales (generado con web/tools/recorridos_zonas.py). Pegar en el editor SQL',
           '-- de Supabase y Run. Se puede correr varias veces: las vías que ya están no se repiten y los tramos se actualizan.',
           'begin;', '']
    out.append('insert into public.base_info (clase, zona, texto, orden)\nselect \'via\', v.zona, v.texto, v.orden from (values')
    out.append(',\n'.join('  (%s, %s, %d)' % (sql_txt(z), sql_txt(t), o) for z, t, o in base))
    out.append(') as v (zona, texto, orden)\nwhere not exists (select 1 from public.base_info b where b.clase = \'via\' and b.zona = v.zona\n'
               '  and %s = %s);\n' % (NORM % 'b.texto', NORM % 'v.texto'))
    out.append('insert into public.tramos_revisar (id, zona, tramo, tipo, estado, nota, geo, usuario) values')
    filas = []
    for t in tramos:
        geo = 'null' if t['geo'] is None else sql_txt(json.dumps(t['geo'], ensure_ascii=False, separators=(',', ':'))) + '::jsonb'
        filas.append("  (%s, %s, %s, %s, 'pendiente', %s, %s, (select id from public.perfiles where rol = 'admin' limit 1))" % (
            sql_txt(t['id']), sql_txt(t['zona']), sql_txt(t['tramo']), sql_txt(t['tipo']), sql_txt(t['nota']), geo))
    out.append(',\n'.join(filas))
    out.append('on conflict (id) do update set zona = excluded.zona, tramo = excluded.tramo, tipo = excluded.tipo, nota = excluded.nota,\n'
               '  geo = excluded.geo, quitado = false, actualizado = now();\n')
    out.append('commit;')
    open(salida, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
    if salida_json: json.dump(tramos, open(salida_json, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('\n'.join(informe))
    print('%d vías para la Base, %d tramos → %s' % (len(base), len(tramos), salida))


if __name__ == '__main__':
    main()

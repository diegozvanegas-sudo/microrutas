# 🌱 Manto Verde, paso 3: arma los dibujos de dibujos_c4.py y los mezcla en datos/origen/manto_verde.json.
#   python -I tools/manto_verde/armar.py <carpeta con man/> [Z1CC0061,…]     (sin lista: todas las de dibujos_c4.py)
# Deja man/<mr>_r.png para revisar el resultado sobre la foto. Después: node tools/generar_manto_verde.mjs
import os,re
AQUI=os.path.dirname(os.path.abspath(__file__));SALIDA=os.path.join(AQUI,'..','..','..','datos','origen','manto_verde.json')
import json,sys,math,io
from PIL import Image,ImageDraw
from shapely.geometry import shape,mapping,Polygon,box,MultiPolygon
from shapely.ops import unary_union,transform
import numpy as np
S=sys.argv[1];SOLO=sys.argv[2].split(',') if len(sys.argv)>2 else None;KY=111194.9;KX=KY*math.cos(math.radians(6.28))
N=256*2**20
def ll(X,Y): return (X/N*360-180)*KX,math.degrees(math.atan(math.sinh(math.pi*(1-2*Y/N))))*KY
def px(x,y):
    lo,la=x/KX,y/KY;s=math.sin(math.radians(la));return (lo+180)/360*N,(0.5-math.log((1+s)/(1-s))/(4*math.pi))*N
class L:
    def __init__(s,mr):
        global N
        d=json.load(open(f'{S}/man/{mr}.json'));N=256*2**d.get('Z',20);s.d=d;s.mr=mr;s.act=unary_union([shape(g).buffer(0) for g in d['act']])
        s.vec=unary_union([shape(g).buffer(0) for m,g in d.get('vec',[])]);s.cons=shape(d['cons']).buffer(0);s.c=[shape(g).buffer(0) for g in d['c']]
    def ep(s,*t): return unary_union([shape(e['g']).buffer(0) for e in s.d['ep'] if any(k in f"{e['n']} {e['a']} {e['cl']}" for k in t)])
    def p(s,*q):
        X,Y,e=s.d['px'];return Polygon([ll(X+x/e,Y+y/e) for x,y in q]).buffer(0)
R={}
def pon(l,g,est,nota,base):
    g=g.buffer(-.15).buffer(.15)
    nue=g.difference(l.act.buffer(.6)).buffer(-.6).buffer(.6).intersection(g);nue=[q for q in getattr(nue,'geoms',[nue]) if q.area>12]
    if 'APROX' in base: nue=[q for q in getattr(g,'geoms',[g])]
    res=g.difference(unary_union(nue)) if nue else g
    lim=lambda q:[Polygon(x.exterior,[h for h in x.interiors if Polygon(h).area>4]).simplify(.12) for x in getattr(q,'geoms',[q]) if x.geom_type=='Polygon' and x.area>3]
    P=[(0,q) for q in lim(res)]+[(1,q) for n in nue for q in lim(n)]
    co=lambda r:[[round(x/KX,7),round(y/KY,7)] for x,y in r.coords]
    R[l.mr]=dict(estado=est,nota=nota,fuente=base,area=round(sum(q.area for _,q in P)),partes=[dict(nueva=n,g=[co(q.exterior)]+[co(h) for h in q.interiors]) for n,q in P])
    X,Y,e=l.d['px'];im=Image.open(f'{S}/man/{l.mr}_f.png');d=ImageDraw.Draw(im,'RGBA')
    for n,q in P:
        c={'clara':(34,197,94),'confirmar':(250,204,21),'sin_dibujo':(239,68,68)}[est]
        m=Image.new('L',im.size,0);k=ImageDraw.Draw(m);f=lambda r:[((px(*z)[0]-X)*e,(px(*z)[1]-Y)*e) for z in r.coords]
        k.polygon(f(q.exterior),fill=110)
        for h in q.interiors:k.polygon(f(h),fill=0)
        im.paste(Image.new('RGB',im.size,c),(0,0),m);d=ImageDraw.Draw(im);d.line(f(q.exterior),fill=(255,0,200) if n else c,width=4)
    for q in getattr(l.act,'geoms',[l.act]): d.line([((px(*z)[0]-X)*e,(px(*z)[1]-Y)*e) for z in q.exterior.coords],fill=(255,255,255),width=1)
    im.thumbnail((1100,1100));im.save(f'{S}/man/{l.mr}_r.png');print(l.mr,est,'hoy',round(l.act.area),'nuevo',R[l.mr]['area'],'partes',len(P),'nuevas',len(nue))
# Forma corta para las tandas. mas: números de espacio público que se suman (los de la imagen _c), solo lo que cae «dentro»;
# menos: zonas que se quitan. Las zonas van en puntos de la hoja de revisión (cuadros de 920 px con la imagen a 915 px).
# dib: zonas a mano sobre la foto (lo que la descripción nombra y no está en la capa de la Alcaldía). solo: recorta todo a esas zonas.
# sin_doble: quita del dibujo lo que ya es de otro lote; sin_casas: quita lo que cae sobre construcciones del catastro. Regla: 🟢 solo si queda a ±15 % del área de la descripción.
_x=open(os.path.join(AQUI,'..','..','public','data','direcciones_lotes.js'),encoding='utf-8-sig').read()
OFICIAL={k:float(v) for k,v in re.findall(r'"(Z\w+)": *\{[^{}]*?"area": *([\d.]+)',_x)}
# cede: quita lo que ya quedó pintado en esos otros lotes de Manto Verde (deben estar armados antes).
def hecho(m):
    d=R.get(m) or json.load(open(SALIDA,encoding='utf8'))['microrrutas'][m];q=lambda r:[(x*KX,y*KY) for x,y in r]
    return unary_union([Polygon(q(x['g'][0]),[q(h) for h in x['g'][1:]]).buffer(0) for x in d['partes']])
def t(mr,nota,mas=(),dentro=None,menos=(),sin_doble=False,est=None,base=True,solo=None,dib=(),sin_casas=False,cede=()):
    l=L(mr);im=Image.open(f'{S}/man/{mr}_c.png').size;q=min(915/im[0],915/im[1])
    zona=lambda z:l.p(*[((x%920)/q,(y%920)/q) for x,y in ([(z[0],z[1]),(z[2],z[1]),(z[2],z[3]),(z[0],z[3])] if not isinstance(z[0],(tuple,list)) else z)])
    aprox=not base;g=Polygon() if aprox else l.act
    if sin_doble: g=g.difference(l.vec)
    if sin_casas: g=g.difference(l.cons)
    s=unary_union([shape(l.d['ep'][i]['g']).buffer(0) for i in mas]) if mas else Polygon()
    if dentro: s=s.intersection(unary_union([zona(z) for z in dentro]))
    if dib: s=s.union(unary_union([zona(z) for z in dib]))
    g=g.union(s.difference(l.vec).difference(l.cons))
    if solo: g=g.intersection(unary_union([zona(z) for z in solo]))
    for z in menos: g=g.difference(zona(z))
    for m in cede: g=g.difference(hecho(m))
    g=g.buffer(0);a=g.area;of=OFICIAL.get(mr) or 0;dif=(a-of)/of if of else 0
    e=est or ('clara' if of and abs(dif)<=.15 else 'confirmar')
    if e=='confirmar' and abs(dif)>.15: nota+=f" Mide {abs(dif)*100:.0f} % {'menos' if dif<0 else 'más'} que la descripción: confirmar en campo."
    f='Espacio público de la Alcaldía + dibujo anterior' if mas and not aprox else 'Espacio público de la Alcaldía' if mas else 'Dibujo anterior'
    pon(l,g,e,nota,('APROX corregido: ' if aprox else '')+f+(' + dibujo a mano' if dib else '')+' + ortofoto 2025')
bloques=re.split(r"^(?=(?:l=L|t)\('(Z\w+)')",open(os.path.join(AQUI,'dibujos_c4.py'),encoding='utf8').read(),flags=re.M)
for mr,b in zip(bloques[1::2],bloques[2::2]):
    if not SOLO or mr in SOLO: exec(b)
M=json.load(open(SALIDA,encoding='utf8'));M['microrrutas'].update(R)
x=json.dumps(M,ensure_ascii=False,indent=1);x=re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]',r'[\1,\2]',x);x=re.sub(r'\],\s+\[','],[',x)
open(SALIDA,'w',encoding='utf8',newline='\n').write(x+'\n')

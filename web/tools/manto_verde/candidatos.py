# 🌱 Manto Verde, paso 2: imagen de cada microrruta para decidir el dibujo (necesita internet, Pillow, numpy y shapely).
#   python -I tools/manto_verde/candidatos.py <carpeta de exportar.mjs> Z1CC0061,Z1CC0046 [margen en m] ['{"Z1CC0141":[lat,lon]}']
# man/<mr>_c.png: ortofoto con lo dibujado hoy (amarillo), espacio público (celeste), otros lotes (naranja), catastro (blanco)
# y el verde detectado (magenta, solo de pista: sigue las copas de los árboles, no el pasto). El 4.º dato mueve el centro.
import json,math,sys,io,urllib.request,urllib.parse,urllib.error,os,time,hashlib,threading
from concurrent.futures import ThreadPoolExecutor as TP
from PIL import Image,ImageDraw,ImageFont
import numpy as np
from shapely.geometry import shape,box,mapping,Polygon,MultiPolygon
from shapely.ops import unary_union,transform
from shapely import set_precision,make_valid
S=sys.argv[1];MRS=sys.argv[2].split(',');PAD=float(sys.argv[3]) if len(sys.argv)>3 else 35
B='https://www.medellin.gov.co/servidormapas/rest/services/'
TODOS=json.load(open(S+'/todos.json',encoding='utf8'))
C4=json.load(open(S+'/c4.json',encoding='utf8'));Z=20;N=256*2**Z
LA0=6.28;KY=111194.9;KX=KY*math.cos(math.radians(LA0))
M=lambda g:transform(lambda x,y,z=None:(np.asarray(x)*KX,np.asarray(y)*KY),g)
# Suave con el servidor de la Alcaldía: pedir muchos lotes a la vez lo hizo cortar la conexión (23/12/2026). Lo bajado queda
# en <carpeta>/cache y no se vuelve a pedir; al primer corte se detiene todo, sin insistir.
class Corte(Exception): pass
def get(u):
    f=os.path.join(S,'cache',hashlib.sha1(u.encode()).hexdigest())
    if os.path.exists(f): return open(f,'rb').read()
    try: d=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=25).read()
    except urllib.error.HTTPError: raise
    except OSError as e: raise Corte('El servidor cortó la conexión: espere y vuelva a correrlo ('+str(e)[:80]+')')
    time.sleep(.1)
    os.makedirs(os.path.dirname(f),exist_ok=True)
    if b'"error"' not in d[:40]:
        tmp=f+str(threading.get_ident());open(tmp,'wb').write(d);os.replace(tmp,f)
    return d
def capa(s,b):
    r=[];o=0
    while True:
        q=dict(f='geojson',where='1=1',geometry=','.join(map(str,b)),geometryType='esriGeometryEnvelope',inSR=4326,outSR=4326,spatialRel='esriSpatialRelIntersects',outFields='*',resultOffset=o,resultRecordCount=1000)
        d=json.loads(get(B+s+'/query?'+urllib.parse.urlencode(q)))
        if 'features' not in d: raise RuntimeError(s+str(d)[:200])
        r+=d['features'];o+=1000
        if len(d['features'])<1000:return [(L1(shape(f['geometry'])),f['properties']) for f in r if f['geometry']]
L1=lambda g:set_precision(make_valid(M(g)),.001).buffer(0)   # al milímetro: evita fallas al cruzar bordes casi iguales
def px(x,y):
    lo,la=x/KX,y/KY;s=math.sin(math.radians(la));return (lo+180)/360*N,(0.5-math.log((1+s)/(1-s))/(4*math.pi))*N
def ll(X,Y): return (X/N*360-180)*KX,math.degrees(math.atan(math.sinh(math.pi*(1-2*Y/N))))*KY
OV=json.loads(sys.argv[4]) if len(sys.argv)>4 else {}
VERDE=len(sys.argv)<=5   # un 5.º dato (cualquiera) omite el verde detectado: más rápido para tandas
def uno(mr):
    global Z,N
    Z=20;N=256*2**Z
    act=[L1(shape(p['g'])) for p in C4[mr]]
    x0,y0,x1,y1=unary_union(act).bounds
    if mr in OV: x0=x1=OV[mr][1]*KX;y0=y1=OV[mr][0]*KY
    x0-=PAD;y0-=PAD;x1+=PAD;y1+=PAD;b=(x0/KX,y0/KY,x1/KX,y1/KY);caja=box(x0,y0,x1,y1)
    while max(px(x1,y0)[0]-px(x0,y0)[0],px(x0,y0)[1]-px(x0,y1)[1])>3100: Z-=1;N=256*2**Z   # lotes grandes: menos detalle
    with TP(3) as t:
        fs=[t.submit(capa,s,b) for s in ['vivienda_ciudad_terri/VC_SGVial_Espacio_Publico/MapServer/1','ServiciosCatastro/Base_Catastral/MapServer/3','ServiciosCatastro/Base_Catastral/MapServer/5','vivienda_ciudad_terri/VM_BienesInmuebles/MapServer/3']]
        X0,Y0=map(int,px(x0,y1));X1,Y1=map(int,px(x1,y0));im=Image.new('RGB',(X1-X0,Y1-Y0))
        ts=[(tx,ty) for tx in range(X0//256,X1//256+1) for ty in range(Y0//256,Y1//256+1)]
        for (tx,ty),d in zip(ts,t.map(lambda c:get(f'{B}ServiciosCiudad/IMAGEN_WEBM_2024/MapServer/tile/{Z}/{c[1]}/{c[0]}'),ts)): im.paste(Image.open(io.BytesIO(d)).convert('RGB'),(tx*256-X0,ty*256-Y0))
        ep,lo,co,bi=[f.result() for f in fs]
    pub=unary_union([g for g,_ in ep]);cons=unary_union([g for g,_ in co if g.area>0]);muni=unary_union([g for g,_ in bi])
    priv=unary_union([g for g,p in lo if p.get('tipo_lote') not in('S','EP','V')])
    suelo=caja.intersection(unary_union([caja.difference(priv),pub,muni])).difference(cons)
    # verde: mascara a la mitad de resolucion
    if not VERDE: v=np.zeros((1,1),bool)
    else: pq=im.resize((im.width//2,im.height//2),Image.BOX);a=np.asarray(pq).astype(int);R,G,Bz=a[...,0],a[...,1],a[...,2];v=((2*G-R-Bz>14)&(G>=R)&(G>=Bz+2)&(G<215)).astype('uint8')*255
    from PIL import ImageFilter as F
    if VERDE: v=Image.fromarray(v).filter(F.MedianFilter(5)).filter(F.MaxFilter(5)).filter(F.MinFilter(5));v=np.asarray(v)>0
    cel=[]
    for r in range(v.shape[0]):
        f=np.flatnonzero(np.diff(np.concatenate([[0],v[r].astype('int8'),[0]])))
        for i,j in zip(f[::2],f[1::2]):
            p,q=ll(X0+i*2,Y0+r*2),ll(X0+j*2,Y0+r*2+2);cel.append(box(p[0],q[1],q[0],p[1]+.01))
    ver=unary_union(cel) if cel else Polygon()
    c=ver.intersection(suelo).buffer(-.35).buffer(.7).buffer(-.35)
    ps=[g for g in getattr(c,'geoms',[c]) if g.area>12];ps=[Polygon(g.exterior,[h for h in g.interiors if Polygon(h).area>10]).simplify(.35) for g in ps];ps.sort(key=lambda g:-g.area)
    e=max(1,min(3,1500/im.width)) if im.width<1500 else 1
    I=im.resize((int(im.width*e),int(im.height*e)));J=I.copy();d=ImageDraw.Draw(J,'RGBA');ft=ImageFont.truetype('arial.ttf',18)
    def lin(g,col,w,fill=None):
        for q in getattr(g,'geoms',[g]):
            if q.geom_type!='Polygon':continue
            k=[((px(*z)[0]-X0)*e,(px(*z)[1]-Y0)*e) for z in q.exterior.coords]
            if fill:d.polygon(k,fill=fill)
            d.line(k,fill=col,width=w)
            for h in q.interiors: d.line([((px(*z)[0]-X0)*e,(px(*z)[1]-Y0)*e) for z in h.coords],fill=col,width=w)
    for g,p in lo: lin(g,(255,255,255,120),1)
    for g,p in ep: lin(g,(0,229,255,255),3)
    for i,g in enumerate(ps): lin(g,(255,0,200,110),1)
    vec=[(m,L1(shape(g))) for m,_,g in TODOS if m!=mr and box(*b).intersects(shape(g))]
    for m,g in vec: lin(g,(255,140,0,255),3)
    for m,g in vec:
        r=g.representative_point();x,y=px(r.x,r.y);d.text(((x-X0)*e,(y-Y0)*e),(m or '')[-4:],fill=(255,170,60),font=ft)
    for g in act: lin(g,(255,235,0,255),3)
    for i,g in enumerate(ps):
        if i<0:
            r=g.representative_point();x,y=px(r.x,r.y);x=(x-X0)*e;y=(y-Y0)*e;d.rectangle((x-2,y-1,x+11*len(str(i))+2,y+19),fill=(0,0,0,190));d.text((x,y),str(i),fill='white',font=ft)
    ua=unary_union(act);lista=[]
    for i,(g,p) in enumerate(ep):
        if g.area<15 or g.distance(ua)>30: continue
        s=g.intersection(ua).area;lista.append(f"{i}:{p.get('nombre_alternativo') or p.get('subtipo')} {g.area:.0f}m2 cubierto {100*s/g.area:.0f}% [{(p.get('complemento') or '').strip()}]")
        r=g.intersection(caja).representative_point();x,y=px(r.x,r.y);x=(x-X0)*e;y=(y-Y0)*e;f2=ImageFont.truetype('arialbd.ttf',max(18,J.width//45));k=d.textbbox((x,y),str(i),font=f2);d.rectangle((k[0]-3,k[1]-2,k[2]+3,k[3]+2),fill=(0,70,90,230));d.text((x,y),str(i),fill='white',font=f2)
    J.save(f'{S}/man/{mr}_c.png');I.save(f'{S}/man/{mr}_f.png')
    json.dump(dict(c=[mapping(g) for g in ps],ep=[dict(n=p.get('nombre_oficial'),a=p.get('nombre_alternativo'),dom=p.get('dominio'),st=p.get('subtipo'),cl=p.get('complemento'),g=mapping(g)) for g,p in ep],vec=[[m,mapping(g)] for m,g in vec],act=[mapping(g) for g in act],px=[X0,Y0,e],Z=Z,cons=mapping(cons),suelo=mapping(suelo)),open(f'{S}/man/{mr}.json','w'))
    enc=ua.intersection(unary_union([g for m,g in vec])).area if vec else 0
    return f"{mr} hoy {ua.area:.0f} partes {len(act)} aprox {sum(1 for p in C4[mr] if p['aprox'])} sobre-construccion {ua.intersection(cons).area:.0f} sobre-privado {ua.intersection(priv).difference(pub).difference(muni).area:.0f} en-otro-lote {enc:.0f}\n   "+' | '.join(lista)
if __name__=='__main__':
    for mr in MRS:
        try:print(uno(mr),flush=True)
        except Corte as ex: print(mr,'CORTE',ex);sys.exit(2)
        except Exception as ex:print(mr,'ERROR',repr(ex)[:300])

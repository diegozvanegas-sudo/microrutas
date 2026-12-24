# 🌱 Dibujos de la cuadrilla 4 (los corre armar.py): un bloque por microrruta, que empieza con l=L('…').
# l.act = dibujo de hoy · l.ep(textos) = espacio público · l.vec = otros lotes · l.cons = construcciones · l.c[i] = verde
# detectado · l.p(puntos) = polígono en píxeles de man/<mr>_c.png. pon(l, forma, estado, nota, fuente)
# Márgenes usados en candidatos.py: 35 m; Z1CC0061 y Z1CC0142 70 m y Z1CC0141 60 m, con centro
# {"Z1CC0142":[6.2908,-75.5452],"Z1CC0061":[6.2722,-75.5497],"Z1CC0141":[6.28895,-75.5558]}
l=L('Z1CC0112');E=l.ep('Carpinelo')
cand=unary_union([l.c[1]]).intersection(E.buffer(.5)).difference(l.vec).difference(l.cons)
pon(l,l.act.union(cand),'confirmar','Se completó el talud sembrado al oriente de la placa, que el dibujo anterior cortaba por la mitad y es espacio público (Parque Carpinelo). Queda más área que la de la descripción (1.326 m²): confirmar en campo si ese talud es de este lote.','Espacio público de la Alcaldía + ortofoto 2025')
l=L('Z1CC0050')
pon(l,l.act.difference(l.p((752,842),(800,775),(870,735),(905,690),(935,690),(930,730),(880,770),(835,815))),'clara','Coincide con el parque diagonal a la iglesia. Solo se quitaron las escaleras.','Dibujo anterior + ortofoto 2025')
l=L('Z1CC0016');g=l.act.union(l.ep('Parque La Madre'))
pon(l,g.difference(l.p((560,625),(615,585),(660,590),(645,650),(590,655),(580,715),(590,755),(535,785),(530,735),(555,690))),'clara','Parque Infantil La Madre completo hasta los bordes de las vías, sin la plazoleta dura.','Espacio público de la Alcaldía + ortofoto 2025')
l=L('Z1CC0134')
pon(l,l.act,'confirmar','El parque coincide con la dirección, pero los árboles tapan el límite con la quebrada y el dibujo mide más que la descripción (450 m²): medirlo en campo.','Dibujo anterior')
l=L('Z1CC0046');g=l.ep('CL 73 47 58','CL 73 46 54','CL 73 45A 36','KR 46 71A 35','Gardel');c74=[q for q in l.act.geoms if q.intersection(l.ep('CL 73 47 58','CL 73 46 54','CL 73 45A 36','KR 46 71A 35').buffer(2.5)).area<.3*q.area]
pon(l,unary_union([g]+c74),'clara','Separadores de la calle 73 con el contorno oficial, el tramo de la calle 74 y la plazoleta Carlos Gardel, que faltaba.','Espacio público de la Alcaldía + dibujo anterior')
l=L('Z1CC0061')
pon(l,l.ep('Parque Recreativo Santa Inés Parque Recreativo Santa Inés').difference(l.cons).difference(l.vec).difference(l.p((1370,612),(1394,617),(1346,1012),(1318,1014))).difference(l.p((1022,560),(1062,566),(1035,730),(1000,725))),'clara','Parque Santa Inés completo: faltaba todo el costado occidental. Sin las canchas ni el Parque UVA de la Alegría, que la descripción no nombra.','Espacio público de la Alcaldía')
l=L('Z1CC0045')
pon(l,l.act.intersection(l.ep('Calvario').buffer(.5)),'confirmar','Coincide con el parque El Calvario; se quitó lo que caía en la calle. Los árboles tapan plazoletas y senderos, por eso mide más que la descripción (2.721 m²): falta medir solo el verde en campo.','Dibujo anterior + espacio público de la Alcaldía')
l=L('Z1CC0015');E=l.ep('Aranjuez')
pon(l,l.act.intersection(E.buffer(.5)).union(E.intersection(l.p((886,1905),(870,1500),(1000,1500),(1050,1750),(1000,1960),(860,2010),(560,2010),(560,1908)))),'confirmar','Parque de Aranjuez con la franja de grama del borde suroriental, que faltaba. Los árboles tapan senderos y plazoletas, por eso mide más que la descripción (2.402 m²): falta medir solo el verde en campo.','Espacio público de la Alcaldía + dibujo anterior')
l=L('Z1CC0142')
pon(l,l.ep('Unidad Deportiva').difference(l.vec).difference(l.cons),'sin_dibujo','El punto aproximado estaba corrido: esta es la Unidad Deportiva Granizal. Lo que queda libre es casi todo piso duro y el verde de alrededor ya está en el lote Z1CC0069: definir qué parte corresponde a este lote.','APROX corregido con espacio público de la Alcaldía')
l=L('Z1CC0141')
pon(l,l.ep('San Nicolás').intersection(l.p((1240,1125),(1300,1110),(1500,1030),(1500,1275),(1225,1262),(1215,1203))).difference(l.vec).difference(l.p((1318,1060),(1405,1065),(1398,1195),(1316,1190))).difference(l.cons),'confirmar','El punto aproximado estaba a unos 200 m: esta es la cancha San Nicolás. El verde de los costados occidental y sur ya está pintado en el lote Z1CC0011; aquí solo va la esquina suroriental, que estaba libre: definir en campo qué lote atiende cada parte.','APROX corregido con espacio público de la Alcaldía + ortofoto 2025')

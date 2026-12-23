"""La casilla de adelanto, apagada, deja la revisión como siempre. Prendida, solo esa vez.
Corre con el Python del motor:
  \"Zonas verdes\\.venv-claude\\Scripts\\python.exe\" zonas_verdes\\test_adelanto.py
"""
import importlib.util
import os
import sys
import tempfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COPIAS = [os.path.join(RAIZ, "zonas_verdes", "auditoria_zonasverdes.py")]
# La copia que usa el portal, fuera de este repositorio. Si no está, se prueba solo la de aquí.
_PORTAL = os.path.join(
    os.path.expanduser("~"), "Documents", "Envarias", "Revisar IA reporte",
    "Aplicaciones", "modulos", "zonas_verdes", "motor", "auditoria_zonasverdes.py")
if os.path.isfile(_PORTAL):
    COPIAS.append(_PORTAL)


def cargar(ruta, nombre):
    carpeta = os.path.dirname(ruta)
    if carpeta not in sys.path:
        sys.path.insert(0, carpeta)
    spec = importlib.util.spec_from_file_location(nombre, ruta)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def foto(sub, fecha, estado=None):
    return {
        "subcarpeta": sub, "fecha": fecha, "hora": "08:00",
        "estado": estado if estado is not None else sub.lower(),
        "coordenadas_visibles": True, "legible": True, "texto_marca": "marca",
        "coordenadas_marca": {"lat": 6.25, "lon": -75.57},
        "archivo": sub + ".jpg", "grupo": "g", "novedades": [],
    }


def paquete(codigo, lote, fecha):
    nombre = f"{codigo}_{lote}_Q1"
    inventario = {"g": {"nombre": nombre, "ruta": "g", "antes": True, "durante": True, "despues": True}}
    filas = [foto("ANTES", fecha), foto("DURANTE", fecha), foto("DESPUES", fecha, "despues"), foto("AC", fecha, "")]
    return filas, inventario


INFORME = {
    "titulo": "LOTES EJECUTADOS",
    "periodo": "PERIODO 1 AL 15 DE DICIEMBRE 2026",
    "filas": [{
        "microruta": "Z2CC0073", "lote": 270, "nombre": "Lote 270", "direccion": "Cra 80",
        "fecha": "04/12/2026", "fechas": {"04/12/2026"}, "cuadrilla": 2, "area": 100,
        "observacion": "", "novedad": "", "ac": "",
    }],
    "total": 1,
}

PROGRAMA = {
    "Z2CC0160": {
        "microruta": "Z2CC0160", "lote": 280, "nombre": "Desde Q2", "direccion": "Cra 50",
        "fecha": "11/12/2026", "fechas": {"11/12/2026"}, "cuadrilla": 4, "area": 50,
        "observacion": "", "novedad": "", "ac": "",
    }
}


def fila_de(mod, filas, inventario, informe, adelanto=False, programacion=None, codigo=None):
    rows = mod.consolidar_carpetas(filas, inventario, "C:\\fotos", informe, adelanto, programacion)
    if codigo is None:
        return rows[0]
    return next(r for r in rows if r["microruta"] == codigo)


def probar(mod):
    ancla, q = mod.ancla_y_quincena(INFORME)
    assert (ancla, q) == ((2026, 12), "Q1"), (ancla, q)
    assert mod._en_anterior("21/11/2026", "Q1", (2026, 12))
    assert mod._en_anterior("30/11/2026", "Q1", (2026, 12))
    assert not mod._en_anterior("15/11/2026", "Q1", (2026, 12))
    assert not mod._en_anterior("02/10/2026", "Q1", (2026, 12))
    assert mod._en_anterior("20/12/2025", "Q1", (2026, 1))
    assert mod._en_anterior("04/12/2026", "Q2", (2026, 12))
    assert not mod.programacion_si_aplica("C:\\no.xlsx", INFORME, False, avisar=False)

    filas, inv = paquete("Z2CC0073", 270, "21/11/2026")
    apagada = fila_de(mod, filas, inv, INFORME, False)
    assert mod.OFICIAL_FECHA_DURANTE_INFORME in apagada["novedad"], apagada["novedad"]
    assert mod.OFICIAL_FECHA_PERIODO in apagada["novedad"], apagada["novedad"]
    assert apagada["ac"] != "SI"
    assert apagada["novedad"] != mod.OFICIAL_ADELANTO
    assert apagada["fecha"] == "04/12/2026"

    prendida = fila_de(mod, filas, inv, INFORME, True)
    assert prendida["novedad"] == mod.OFICIAL_ADELANTO, prendida["novedad"]
    assert prendida["ac"] == "SI", (prendida["ac"], prendida["observaciones"])
    assert prendida["fecha"] == "04/12/2026"

    vieja, inv_v = paquete("Z2CC0073", 270, "02/10/2026")
    octubre = fila_de(mod, vieja, inv_v, INFORME, True)
    assert mod.OFICIAL_FECHA_PERIODO in octubre["novedad"], octubre["novedad"]
    assert octubre["novedad"] != mod.OFICIAL_ADELANTO
    assert octubre["ac"] != "SI"

    fuera, inv_f = paquete("Z2CC0160", 280, "23/11/2026")
    sin = fila_de(mod, fuera, inv_f, INFORME, False, PROGRAMA, "Z2CC0160")
    assert mod.OFICIAL_NO_EN_INFORME in sin["novedad"], sin["novedad"]
    assert sin["novedad"] != mod.OFICIAL_ADELANTO

    con = fila_de(mod, fuera, inv_f, INFORME, True, PROGRAMA, "Z2CC0160")
    assert con["novedad"] == mod.OFICIAL_ADELANTO, (con["novedad"], con["ac"], con["observaciones"])
    assert mod.OFICIAL_NO_EN_INFORME not in con["novedad"]
    assert con["cuadrilla"] == 4
    assert con["direccion"] == "Cra 50"
    assert "Fechas en las fotos" in con["observaciones"]
    assert "Informe Emvarias" not in con["observaciones"]

    ninguna = fila_de(mod, fuera, inv_f, INFORME, True, None, "Z2CC0160")
    assert mod.OFICIAL_NO_EN_INFORME in ninguna["novedad"], ninguna["novedad"]

    # Dos fechas: la del informe y una de la quincena anterior. No es defecto si la casilla está prendida.
    mixtas = [foto("ANTES", "04/12/2026"), foto("DURANTE", "21/11/2026"),
              foto("DESPUES", "04/12/2026", "despues"), foto("AC", "04/12/2026", "")]
    mezcla = fila_de(mod, mixtas, inv, INFORME, True)
    assert mezcla["novedad"] == mod.OFICIAL_ADELANTO, mezcla["novedad"]
    assert mezcla["ac"] == "SI", mezcla["observaciones"]
    assert "fechas visibles diferentes" not in mezcla["observaciones"]


def probar_excel(mod):
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = "Q2"
    ws.append(["titulo"])
    ws.append(["CUADRILLA", "MICRORRUTA", "LOTE", "DESCRIPCION", "DIRECCION", "AREA m2",
               "FRECUENCIA", "SEMANA", "DIA", "EJECUCION", "FECHA", "OBSERVACION"])
    ws.append([4, "Z2CC0160", 280, "Sin fecha", "Cra 1", 10, "", "", "", "", None, "ADELANTADO Q1"])
    ws.append([9, "Z2CC0160", 281, "Con fecha", "Cra 2", 20, "", "", "", "", "11/12/2026", "ADELANTADO Q1"])
    fd, ruta = tempfile.mkstemp(suffix=".xlsx")
    os.close(fd)
    wb.save(ruta)
    try:
        datos = mod.leer_programacion(ruta, "Q2")
    finally:
        os.remove(ruta)
    assert list(datos) == ["Z2CC0160"], datos
    assert datos["Z2CC0160"]["fecha"] == "11/12/2026"
    assert datos["Z2CC0160"]["cuadrilla"] == 9
    assert datos["Z2CC0160"]["novedad"] == ""
    real = os.path.join(os.path.expanduser("~"), "Downloads", "2026_12_Diciembre_Programacion_CW394406_lleno.xlsx")
    if os.path.isfile(real):
        q2 = mod.leer_programacion(real, "Q2")
        assert "Z2CC0160" in q2, "Z2CC0160 no salió de la hoja Q2"
        assert len(q2) > 100, len(q2)


def probar_hoja_clus(mod):
    """El informe de Emvarias abre en RESUMEN. Las microrrutas están en la hoja CLUS."""
    from openpyxl import Workbook
    wb = Workbook()
    wb.active.title = "RESUMEN"
    wb.active["A1"] = "RESUMEN CANTIDAD DE OBRAS"
    clus = wb.create_sheet("CLUS")
    clus["A2"] = "LOTES EJECUTADOS CW394406"
    clus["A3"] = "PERIODO 1 AL 15 DE DICIEMBRE 2026"
    clus["A6"] = "Z9CC0001"
    clus["B6"] = 1
    clus["E6"] = "2026-12-04"
    clus["F6"] = 9
    fd, ruta = tempfile.mkstemp(suffix=".xlsx")
    os.close(fd)
    try:
        wb.save(ruta)
        wb.close()
        datos = mod.leer_informe(ruta)
        assert datos["filas"] and datos["filas"][0]["microruta"] == "Z9CC0001", datos["filas"]
        assert "DICIEMBRE" in datos["periodo"], datos["periodo"]
    finally:
        os.remove(ruta)


def main():
    for i, ruta in enumerate(COPIAS):
        if not os.path.isfile(ruta):
            raise SystemExit("No está " + ruta)
        mod = cargar(ruta, "motor_adelanto_" + str(i))
        if hasattr(mod, "lote_fotos"):
            mod.lote_fotos.revisar_carpeta = lambda *a, **k: {}
        probar(mod)
        probar_excel(mod)
        probar_hoja_clus(mod)
        print("ok", ruta)


if __name__ == "__main__":
    main()

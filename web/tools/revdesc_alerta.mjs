// 📝 Revisión de descripciones · alerta automática por microrruta (solo para priorizar, no es veredicto). Las mismas reglas
// del Excel del piloto (datos/contrato/revision_descripciones/armar_revision.py, 16/12/2026):
//   🔴 (2) sin dibujo o solo uno aproximado (APROX); texto del mapa distinto (un polígono, parecido ≤ 0,70) con el área
//          fuera de ±20 %; área dibujada fuera de ±50 %; la BD dice «deshabilitada».
//   🟡 (1) área entre ±20 y ±50 %; texto parecido pero no igual (≤ 0,97); texto distinto con el área dentro de ±20 %;
//          además tiene polígonos aproximados; la BD dice «anexo» o «actualizada».
// La usa tools/generar_descripciones.mjs; prueba en tests/revdesc.test.mjs.

// Texto con tildes dañadas (UTF-8 leído como latin-1): se arregla; si no se puede, queda igual
export function arreglar(s) {
    s = String(s == null ? '' : s).trim();
    if (/[ÃÂ]/.test(s)) { try { s = decodeURIComponent(escape(s)); } catch { /* queda igual */ } }
    return s;
}
export function normal(s) {
    return arreglar(s).replace(/\ufffd|ï¿½/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ').trim();
}
export function limpio(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

// Parecido entre dos textos (0 a 1), igual a difflib.SequenceMatcher(None, a, b).ratio() de Python (con su «autojunk»)
export function parecido(a, b) {
    a = String(a); b = String(b);
    if (!a.length && !b.length) return 1;
    const n = b.length, b2j = new Map();
    for (let j = 0; j < n; j++) { const c = b[j]; if (!b2j.has(c)) b2j.set(c, []); b2j.get(c).push(j); }
    if (n >= 200) { const tope = Math.floor(n / 100) + 1; for (const [c, js] of b2j) if (js.length > tope) b2j.delete(c); }
    function largo(alo, ahi, blo, bhi) {
        let bi = alo, bj = blo, bk = 0, j2len = new Map();
        for (let i = alo; i < ahi; i++) {
            const nuevo = new Map();
            for (const j of b2j.get(a[i]) || []) {
                if (j < blo) continue;
                if (j >= bhi) break;
                const k = (j2len.get(j - 1) || 0) + 1;
                nuevo.set(j, k);
                if (k > bk) { bi = i - k + 1; bj = j - k + 1; bk = k; }
            }
            j2len = nuevo;
        }
        while (bi > alo && bj > blo && a[bi - 1] === b[bj - 1]) { bi--; bj--; bk++; }
        while (bi + bk < ahi && bj + bk < bhi && a[bi + bk] === b[bj + bk]) bk++;
        return [bi, bj, bk];
    }
    let iguales = 0;
    const cola = [[0, a.length, 0, n]];
    while (cola.length) {
        const [alo, ahi, blo, bhi] = cola.pop(), [i, j, k] = largo(alo, ahi, blo, bhi);
        if (!k) continue;
        iguales += k;
        if (alo < i && blo < j) cola.push([alo, i, blo, j]);
        if (i + k < ahi && j + k < bhi) cola.push([i + k, ahi, j + k, bhi]);
    }
    return 2 * iguales / (a.length + n);
}

// oficial: { descripcion, area, obs }; poligonos: propiedades de la capa de esa microrruta ({ Descripcio, Area_m2, APROX })
// → { alerta: 0|1|2, motivo, npol, area_dib, texto_mapa }
export function alertaDe(oficial, poligonos) {
    const todos = poligonos || [], ps = todos.filter((p) => !p.APROX), aprox = todos.filter((p) => p.APROX);
    const ae = Number(oficial.area) || 0, ad = Math.round(ps.reduce((s, p) => s + (Number(p.Area_m2) || 0), 0));
    const dif = ae ? (ad - ae) / ae : null, obs = limpio(oficial.obs);
    const motivos = [];
    let nivel = 0;
    const subir = (n) => { nivel = Math.max(nivel, n); };
    if (!ps.length && aprox.length) { motivos.push('Sin mapa oficial: solo tiene un polígono aproximado, ubicado por la dirección'); subir(2); }
    else if (!ps.length) { motivos.push('No tiene dibujo en el mapa'); subir(2); }
    else if (aprox.length) { motivos.push('Además tiene ' + aprox.length + ' polígono(s) aproximado(s), no oficiales'); subir(1); }
    if (ps.length === 1) {
        const q = parecido(normal(oficial.descripcion), normal(ps[0].Descripcio));
        if (q <= 0.7) { motivos.push('El texto del mapa es distinto a la descripción oficial'); subir(dif === null || Math.abs(dif) > 0.2 ? 2 : 1); }
        else if (q <= 0.97) { motivos.push('El texto del mapa se parece pero no es igual'); subir(1); }
    } else if (ps.length > 1) motivos.push('Partida en ' + ps.length + ' polígonos: revisar que entre todos cubran la descripción');
    if (dif !== null && ps.length) {
        const pct = (dif > 0 ? '+' : '') + Math.round(dif * 100) + '%';
        if (Math.abs(dif) > 0.5) { motivos.push('Área dibujada ' + pct + ' frente al contrato'); subir(2); }
        else if (Math.abs(dif) > 0.2) { motivos.push('Área dibujada ' + pct + ' frente al contrato'); subir(1); }
    }
    if (obs) {
        if (/deshabilit/i.test(obs)) { subir(2); motivos.push('Microrruta deshabilitada según la observación'); }
        else if (/anexo|actualizad/i.test(obs)) { subir(1); motivos.push('Cambió hace poco (anexo o actualización): mirar que el mapa ya lo tenga'); }
    }
    const textos = ps.map((p) => limpio(arreglar(p.Descripcio)));
    let texto = textos.length === 1 ? textos[0] : textos.map((t, i) => (i + 1) + ') ' + t).join(' | ');
    if (!ps.length && aprox.length) texto = '(sin dibujo oficial; polígono aproximado) ' + limpio(arreglar(aprox[0].Descripcio));
    return { alerta: nivel, motivo: motivos.join('; ') || 'Texto y área del mapa cuadran con el contrato', npol: ps.length,
        area_dib: ps.length ? ad : null, texto_mapa: texto.slice(0, 3000) };
}

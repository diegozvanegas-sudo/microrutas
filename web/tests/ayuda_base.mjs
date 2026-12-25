// Para las pruebas: almacén del equipo y base de mentira con la forma de Supabase
export const almacen = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };
// Base de mentira con la forma de Supabase: filtra, guarda, borra (menos lo ajeno, sin dar error) y se puede quedar sin señal
export function base(tablas, clave) {
    let red = true;
    const consulta = (t) => {
        const f = []; let modo = 'leer', datos, uno = false, rango = null;
        const correr = () => {
            if (!red) return { error: { message: 'Failed to fetch' }, data: null };
            const cumple = (r) => f.every((g) => g(r));
            let out = tablas[t].filter(cumple);
            if (modo === 'borrar') { out = out.filter((r) => !r.ajeno); tablas[t] = tablas[t].filter((r) => !out.includes(r)); }
            if (modo === 'subir') out = [].concat(datos).map((d) => {
                const i = tablas[t].findIndex((r) => clave.every((p) => String(r[p]) === String(d[p]))), n = { ...(tablas[t][i] || {}), ...d };
                if (i < 0) tablas[t].push(n); else tablas[t][i] = n;
                return n;
            });
            if (rango) out = out.slice(rango[0], rango[1] + 1);
            return { data: structuredClone(uno ? out[0] : out), error: null };
        };
        const q = {
            select: () => q, order: () => q, delete: () => { modo = 'borrar'; return q; }, upsert: (d) => { modo = 'subir'; datos = d; return q; },
            eq: (c, v) => { f.push((r) => String(r[c]) === String(v)); return q; }, gte: (c, v) => { f.push((r) => r[c] >= v); return q; },
            range: (a, b) => { rango = [a, b]; return q; }, single: () => { uno = true; return q; }, then: (ok, mal) => Promise.resolve(correr()).then(ok, mal),
        };
        return q;
    };
    return { from: consulta, red: (v) => { red = v; }, tablas };
}
export const desc = (id, mas) => ({ id, tipo: 'cerramiento', fecha: '2026-12-20', sector: 'ORIGINAL', campos: {}, textos: {}, filas: [], estado: 'borrador', creado: '2026-12-20T10:00:00Z', actualizado: '2026-12-20T10:00:00Z', ...mas });
export const rep = (n, texto) => ({ fecha: '2026-12-23', cuad: '4', items: Array.from({ length: n }, (_, i) => ({ mr: 'Z1CC000' + i, lote: String(i) })), texto });

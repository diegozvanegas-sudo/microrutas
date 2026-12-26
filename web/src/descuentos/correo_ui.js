// Ventana ✉️ Armar correo (descuentos.html). El archivo se genera al abrirla: así, al tocar «Abrir el correo», se descarga y
// se abre la redacción en el mismo toque (si no, el navegador bloquea la pestaña). Un enlace no puede adjuntar archivos.
import { $, toast } from '../subsanaciones/ui.js';
import { esc } from '../subsanaciones/util.js';
import { textoError } from '../errores.js';
import { textosCorreo, traerPrefs, guardarPrefs, leerCopiaCorreo, prefs, problema, enlaceCorreo } from './correo.js';

// dep: { supabase, usuario (id), documento() → d, falta(d) → [textos], armar(que, aviso) → doc, bajar(doc), fotos() → n }
export function crearCorreo(dep) {
    var dlg = $('dlg-correo'), doc = null, vez = 0, armado = null, c = prefs(null), guardando = false;
    var campo = function (k) { return $('dz-co-' + k); };
    var movil = function () { return window.matchMedia('(pointer: coarse)').matches; };
    function estado(t, mal) { $('dz-co-estado').textContent = t || ''; $('dz-co-estado').classList.toggle('dz-mal', !!mal); }
    function adjunto() { return dlg.querySelector('input[name="dz-co-adjunto"]:checked').value; }
    function fijos() {
        var o = { adjunto: adjunto() };
        ['para', 'cc', 'cuenta', 'contrato', 'saludo', 'firma', 'cargo'].forEach(function (k) { o[k] = campo(k).value.trim(); });
        return o;
    }
    // Lo escrito a mano en el asunto o el texto no se pisa al cambiar el contrato o la firma
    function escribir(siempre) {
        var t = textosCorreo(dep.documento(), fijos(), dep.fotos());
        ['asunto', 'cuerpo'].forEach(function (k) { if (siempre || !armado || campo(k).value === armado[k]) campo(k).value = t[k]; });
        armado = t;
    }
    function ponerFijos(p) {
        c = p;
        ['para', 'cc', 'cuenta', 'contrato', 'saludo', 'firma', 'cargo'].forEach(function (k) { campo(k).value = p[k]; });
        dlg.querySelector('input[name="dz-co-adjunto"][value="' + (p.adjunto === 'pdf' ? 'pdf' : 'word') + '"]').checked = true;
        $('dz-co-fijos').open = !p.para || !p.contrato || !p.firma;
    }
    async function prepararArchivo() {
        var v = ++vez, que = adjunto();
        doc = null;
        $('dz-co-abrir').disabled = true; $('dz-co-compartir').hidden = true;
        $('dz-co-archivo').textContent = 'Preparando el archivo…';
        try {
            var x = await dep.armar(que, function (t) { if (v === vez) $('dz-co-archivo').textContent = t; });
            if (v !== vez || !dlg.open) return;
            doc = x;
            $('dz-co-archivo').textContent = '📎 ' + x.nombre + ' · ' + x.nFotos + (x.nFotos === 1 ? ' foto' : ' fotos');
            $('dz-co-abrir').disabled = false;
            $('dz-co-compartir').hidden = !(movil() && navigator.canShare && navigator.canShare({ files: [archivo()] }));
        } catch (e) { if (v === vez) $('dz-co-archivo').innerHTML = '<span class="dz-mal">No se pudo preparar el archivo: ' + esc(textoError(e)) + '</span>'; }
    }
    function archivo() { return new File([doc.bytes], doc.nombre, { type: doc.tipo }); }
    function mensaje() { return Object.assign(fijos(), { asunto: campo('asunto').value.trim(), cuerpo: campo('cuerpo').value.trim() }); }
    function listo() {
        var m = mensaje(), p = problema(m);
        if (p) { estado('⚠ ' + p, true); if (/para quién/.test(p)) { campo('para').focus(); } return null; }
        return doc ? m : null;
    }
    async function copiarTexto(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } }

    async function abrir() {
        var d = dep.documento();
        if (!d.filas.length) return toast('Agregue al menos un lote antes de armar el correo.');
        var falta = dep.falta(d);
        $('dz-co-faltan').hidden = !falta.length;
        $('dz-co-faltan').textContent = falta.length ? '⚠ Al documento todavía le falta: ' + falta.join(' · ') : '';
        estado(''); armado = null;
        ponerFijos(prefs(leerCopiaCorreo(localStorage, dep.usuario)));
        escribir(true);
        dlg.showModal();
        prepararArchivo();
        var v = vez, antes = JSON.stringify(fijos()), p = await traerPrefs(dep.supabase, localStorage, dep.usuario);
        // Si ya empezó a escribir, lo que llega de la cuenta no se lo cambia
        if (v !== vez || !dlg.open || JSON.stringify(fijos()) !== antes || JSON.stringify(p) === JSON.stringify(c)) return;
        var otro = p.adjunto !== adjunto();
        ponerFijos(p); escribir(false);
        if (otro) prepararArchivo();
    }
    $('dz-correo').onclick = abrir;
    ['contrato', 'saludo', 'firma', 'cargo'].forEach(function (k) { campo(k).addEventListener('input', function () { escribir(false); }); });
    dlg.querySelectorAll('input[name="dz-co-adjunto"]').forEach(function (i) { i.addEventListener('change', prepararArchivo); });
    $('dz-co-rearmar').onclick = function () { escribir(true); estado('Texto armado otra vez con los datos del documento.'); };
    $('dz-co-guardar').onclick = async function () {
        if (guardando) return;
        guardando = true; this.disabled = true; estado('Guardando…');
        var r = await guardarPrefs(dep.supabase, localStorage, dep.usuario, fijos());
        guardando = false; this.disabled = false;
        if (r.cuenta) estado('✓ Guardado en su cuenta: la próxima vez sale así en el computador y en el celular.');
        else if (r.equipo) estado('Quedó solo en este equipo' + (r.error ? ': ' + textoError(r.error) : '') + '.', !!r.error);
        else estado('⚠ No se guardó: ' + textoError(r.error) + '.', true);
    };
    $('dz-co-copiar').onclick = async function () {
        var m = mensaje();
        estado(await copiarTexto(m.asunto + '\n\n' + m.cuerpo) ? '✓ Asunto y texto copiados.' : '⚠ Este navegador no dejó copiar: seleccione el texto y cópielo.');
    };
    $('dz-co-abrir').onclick = function () {
        var m = listo();
        if (!m) return;
        var e = enlaceCorreo(m, movil()), que = /pdf/.test(doc.tipo) ? 'PDF' : 'Word';
        if (e.sinTexto) copiarTexto(m.cuerpo);
        dep.bajar(doc);
        if (movil()) location.href = e.url;
        else window.open(e.url, '_blank', 'noopener');
        estado('Se descargó el ' + que + ': adjúntelo en el correo que se abrió' + (e.sinTexto ? ' y pegue el texto (es largo: quedó copiado)' : '') + '. Cuando lo envíe, marque «Ya se emitió» y guárdelo en el historial.');
    };
    $('dz-co-compartir').onclick = async function () {
        var m = listo();
        if (!m) return;
        try { await navigator.share({ files: [archivo()], title: m.asunto, text: m.cuerpo }); estado('Compartido con el archivo. Revise que el destinatario sea ' + m.para + '.'); }
        catch (e) { if (!e || e.name !== 'AbortError') estado('⚠ No se pudo compartir: ' + textoError(e) + '.', true); }
    };
    $('dz-co-cerrar').onclick = function () { dlg.close(); };
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () {
        vez++; doc = null; armado = null;
        dlg.querySelectorAll('input:not([type="radio"]), textarea').forEach(function (i) { i.value = ''; });
        $('dz-co-archivo').textContent = ''; $('dz-co-faltan').textContent = ''; estado('');
    });
}

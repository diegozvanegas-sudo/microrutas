// Prueba los cierres de seguridad (0054 y 0055) en una transacción que se deshace. SOLO contra una base local desechable:
//   PRUEBA_DB_URL=postgresql://postgres:postgres@127.0.0.1:<puerto>/postgres node scripts/probar_seguridad.mjs
import assert from 'node:assert/strict';
import pg from 'pg';

const url = process.env.PRUEBA_DB_URL || '';
if (!/@(localhost|127\.0\.0\.1):/.test(url)) throw new Error('Ponga PRUEBA_DB_URL con una base local. Esta prueba no corre en la base real.');
const db = new pg.Client({ connectionString: url });
await db.connect();
const q = async (s, p) => (await db.query(s, p)).rows;
const DUENO = async () => { await db.query('reset role'); await db.query("select set_config('request.jwt.claims', '', true)"); };
const como = async (id, sesion) => { await DUENO(); await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: 'authenticated', session_id: sesion })]); await db.query('set local role authenticated'); };
let ok = 0;
const caso = async (n, fn) => {
  await db.query('savepoint c');
  try { await fn(); console.log('  ✓ ' + n); ok++; } catch (e) { console.log('  ✗ ' + n + '\n    ' + e.message.split('\n')[0]); process.exitCode = 1; }
  await db.query('rollback to savepoint c');
};
const visita = (id) => q("insert into visitas (id, tipo, lote) values ($1, 'EJECUCION', '1') returning id, creado_por", [id || null]).then((r) => r[0]);
const falla = async (fn, re) => { await db.query('savepoint f'); await assert.rejects(fn, re); await db.query('rollback to savepoint f'); };

await db.query('begin');
try {
  if ((await q("select to_regclass('public.preguntas_uso') t"))[0].t) await q('delete from preguntas_uso');   // que no cuente lo de otras pruebas
  const nueva = async (correo, rol) => {
    const id = (await q("insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at) values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $1, 'x', now(), now()) returning id", [correo]))[0].id;
    if (rol) await q("update perfiles set rol = $2 where id = $1", [id, rol]);
    return id;
  };
  const adm = await nueva('adm@seg.test', 'admin'), ana = await nueva('ana@seg.test'), beto = await nueva('beto@seg.test');
  await q("insert into accesos (usuario, app) values ($1, 'microrutas'), ($2, 'microrutas')", [ana, beto]);
  const sesion = async (u) => (await q('insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), $1, now(), now()) returning id', [u]))[0].id;
  const cuantas = async (u) => { await DUENO(); return (await q('select id from auth.sessions where user_id = $1', [u])).map((x) => x.id); };

  console.log('Sesiones');
  await caso('contraseña nueva: se cierran las sesiones de esa persona', async () => {
    await sesion(beto); await como(adm); await q("select admin_editar_usuario(usuario => $1, clave => 'Inventada-99')", [beto]); assert.deepEqual(await cuantas(beto), []);
  });
  await caso('cambiar solo el nombre no saca a nadie', async () => {
    await sesion(beto); await como(adm); await q("select admin_editar_usuario(usuario => $1, nombre => 'Beto 2')", [beto]); assert.equal((await cuantas(beto)).length, 1);
  });
  await caso('el administrador que cambia la suya sigue en su sesión y cierra las otras', async () => {
    const s = await sesion(adm); await sesion(adm); await como(adm, s); await q("select admin_editar_usuario(usuario => $1, clave => 'Inventada-99')", [adm]); assert.deepEqual(await cuantas(adm), [s]);
  });
  await caso('cuenta desactivada no lee nada con el token que ya tenía; al activarla, sí', async () => {
    await como(beto); await visita(); assert.equal((await q('select 1 from visitas')).length, 1);
    await como(adm); await q('select admin_editar_usuario(usuario => $1, activo => false)', [beto]); await como(beto); assert.equal((await q('select 1 from visitas')).length, 0);
    await como(adm); await q('select admin_editar_usuario(usuario => $1, activo => true)', [beto]); await como(beto); assert.equal((await q('select 1 from visitas')).length, 1);
  });
  await caso('un administrador desactivado deja de ser administrador', async () => {
    await q("update auth.users set banned_until = 'infinity' where id = $1", [adm]); await como(adm); assert.equal((await q('select es_admin() a'))[0].a, false);
  });

  console.log('Dueño');
  for (const [t, col, val, donde] of [['descuentos', 'sector', 'x', "sector = 'x'"], ['reportes_ejecucion', 'fecha, cuadrilla', "2001-01-01', '4", "fecha = '2001-01-01'"]]) {
    await caso(t + ': otro lo corrige, pero no se queda con él ni lo borra; su dueño sí', async () => {
      await como(beto); await q(`insert into ${t} (${col}) values ('${val}')`);
      await como(ana); assert.equal((await db.query(`update ${t} set usuario = $1 where ${donde}`, [ana])).rowCount, 1);
      assert.equal((await db.query(`delete from ${t} where ${donde}`)).rowCount, 0);
      await como(beto); assert.equal((await db.query(`delete from ${t} where ${donde}`)).rowCount, 1);
    });
  }
  await caso('un descuento nuevo queda a nombre de quien lo crea', async () => {
    await como(ana); assert.equal((await q("insert into descuentos (sector, usuario) values ('y', $1) returning usuario", [beto]))[0].usuario, ana);
  });
  await caso('al eliminar la cuenta su descuento se conserva sin dueño', async () => {
    await como(beto); await q("insert into descuentos (sector) values ('z')"); await como(adm); await q('select admin_eliminar_usuario($1)', [beto]);
    await DUENO(); assert.deepEqual(await q("select usuario from descuentos where sector = 'z'"), [{ usuario: null }]);
  });

  console.log('Número de la visita');
  await caso('nadie aparta números: el pedido se ignora y el compañero registra', async () => {
    await como(ana); const v = await visita('SUB-99999'); assert.match(v.id, /^SUB-\d{5}$/); assert.notEqual(v.id, 'SUB-99999'); await como(beto); assert.ok((await visita()).id);
  });
  await caso('los números apartados antes se saltan', async () => {
    const n = +(await q("select nextval('visitas_sub_seq') n"))[0].n, id = (k) => 'SUB-' + String(n + k).padStart(5, '0');
    await visita(id(1)); await visita(id(2)); await como(beto); assert.equal((await visita()).id, id(3));
  });
  await caso('«Deshacer» conserva el número de la propia, no el de otro', async () => {
    await como(beto); const v = await visita(); await q('delete from visitas where id = $1', [v.id]);
    await como(ana); assert.notEqual((await visita(v.id)).id, v.id); await como(beto); assert.equal((await visita(v.id)).id, v.id);
  });
  await caso('la papelera del administrador conserva el número y el dueño', async () => {
    await como(beto); const v = await visita(); await q('delete from visitas where id = $1', [v.id]); await como(adm);
    await q("select restaurar_borrado((select id from cambios where tabla = 'visitas' and fila = $1 and accion = 'borrar'))", [v.id]);
    await DUENO(); assert.deepEqual(await q('select creado_por from visitas where id = $1', [v.id]), [{ creado_por: beto }]);
  });

  console.log('Preguntas');
  const pregunta = (n) => q("insert into preguntas (texto) select 'p' from generate_series(1, $1)", [n]);
  await caso('30 al día por persona; borrar no devuelve cupo; otro sigue con el suyo', async () => {
    await como(ana); await pregunta(30); await falla(() => pregunta(1), /30 preguntas hoy/); await q('delete from preguntas'); await falla(() => pregunta(1), /30 preguntas hoy/);
    await como(beto); await pregunta(1);
  });
  await caso('100 al día entre todos', async () => {
    await DUENO(); for (const c of ['c', 'd', 'e']) await q("insert into preguntas_uso values ($1, (now() at time zone 'America/Bogota')::date, 30)", [await nueva(c + '@seg.test')]);
    await como(ana); await pregunta(10); await falla(() => pregunta(1), /100 preguntas hoy/);
  });
  await caso('nadie lee ni cambia el contador', async () => { await como(ana); await falla(() => q('select * from preguntas_uso'), /permission denied/); await falla(() => q('update preguntas_uso set n = 0'), /permission denied/); });

  console.log('Avisos');
  const alertas = async (u) => { await como(u); return (await q('select clase, texto from admin_alertas()')).filter((a) => !/@seg\.test/.test(a.texto) || /intruso/.test(a.texto)); };
  await caso('sale el cambio de rol, los borrados en cantidad, la cuenta desconocida y el tope', async () => {
    await como(adm); await q("select admin_editar_usuario(usuario => $1, rol => 'admin')", [ana]);
    await como(beto); for (let i = 0; i < 10; i++) await visita(); await q('delete from visitas'); await pregunta(30); await DUENO(); await nueva('intruso@seg.test');
    const a = await alertas(adm); for (const c of ['permiso', 'borrados', 'cuenta', 'tope']) assert.ok(a.some((x) => x.clase === c), 'falta ' + c);
  });
  await caso('nueve borrados o un cambio de nombre no avisan', async () => {
    const antes = await alertas(adm);   // preparar los datos ya cambió un rol
    await como(adm); await q("select admin_editar_usuario(usuario => $1, nombre => 'Otra')", [ana]); await como(beto); for (let i = 0; i < 9; i++) await visita(); await q('delete from visitas');
    assert.deepEqual(await alertas(adm), antes);
  });
  await caso('un interventor no ve los avisos', async () => { await falla(() => alertas(ana), /Solo un administrador/); });
  // ---------- 0055 ----------
  console.log('Fotos de los descuentos');
  const D1 = '22222222-2222-2222-2222-222222222222', D2 = '33333333-3333-3333-3333-333333333333';
  const foto = (carpeta, u, hace = '0') => q("insert into storage.objects (bucket_id, name, owner, owner_id, created_at) values ('fotos-descuentos', $1, $2, $3, now() - $4::interval)", [carpeta + '/a/f.jpg', u, String(u), hace]);
  const borrarFotos = async () => (await db.query("delete from storage.objects where bucket_id = 'fotos-descuentos'")).rowCount;
  // La base de Storage no deja borrar por SQL sin esto; las reglas de permisos se aplican igual
  const conFoto = async () => { await DUENO(); await q("select set_config('storage.allow_delete_query', 'true', true)"); await como(beto); await q("insert into descuentos (id, sector) values ($1, 'b')", [D1]); await foto(D1, beto); };
  await caso('otro no borra las fotos cambiando el id del descuento', async () => {
    await conFoto(); await como(ana); assert.equal(await borrarFotos(), 0);
    await q('update descuentos set id = $1 where id = $2', [D2, D1]); assert.equal((await q('select 1 from descuentos where id = $1', [D1])).length, 1);
    await falla(() => q("insert into descuentos (id, sector) values ($1, 'a')", [D1]), /duplicate key/); assert.equal(await borrarFotos(), 0);
  });
  await caso('ni creando uno con el id de una carpeta que ya tenía fotos (borrado, o subidas antes de guardar)', async () => {
    await conFoto(); await borrarFotos(); await q('delete from descuentos where id = $1', [D1]); await foto(D1, beto, '1 minute');
    await como(ana); await q("insert into descuentos (id, sector, creado) values ($1, 'a', '2020-01-01')", [D1]); await q("update descuentos set creado = '2020-01-01' where id = $1", [D1]);
    assert.equal(await borrarFotos(), 0); await como(beto); assert.equal(await borrarFotos(), 1);
  });
  await caso('quien creó el descuento borra las fotos que subió otro; el administrador, todas', async () => {
    await conFoto(); await como(ana); await foto(D1 + '/x', ana); await como(beto); assert.equal(await borrarFotos(), 2);
    await foto(D1, beto); await como(adm); assert.equal(await borrarFotos(), 1);
  });
  await caso('otro sigue corrigiendo el descuento como lo hace la página (upsert)', async () => {
    await conFoto(); await como(ana);
    const r = await q("insert into descuentos (id, sector) values ($1, 'corregido') on conflict (id) do update set id = excluded.id, sector = excluded.sector returning id, sector, usuario", [D1]);
    assert.deepEqual(r, [{ id: D1, sector: 'corregido', usuario: beto }]);
  });

  console.log('Firmas de la visita');
  const FALSA = "insert into visitas (tipo, lote, observaciones, items_subsanados, subsanado_por, subsanado_por_id, modificado_por, creado) values ('EJECUCION', '1', $1, $2, 'Beto', $3, 'Beto', '2020-01-01') returning *";
  await caso('una visita nueva no dice que la subsanó o cambió otro, ni trae otra fecha de registro', async () => {
    await como(ana); const v = (await q(FALSA, ['LOTE CERRADO', [], beto]))[0];
    assert.deepEqual([v.estado, v.subsanado_por, v.subsanado_por_id, v.modificado_por, v.creado_por], ['CERRADO', null, null, null, ana]); assert.ok(Date.now() - v.creado < 864e5);
  });
  await caso('si nace subsanada, la firma quien la registra', async () => {
    await como(ana); const v = (await q(FALSA, [null, ['x'], beto]))[0]; assert.deepEqual([v.estado, v.subsanado_por_id], ['SUBSANADO', ana]);
  });
  await caso('el número de una visita guardada no se cambia', async () => {
    await como(ana); const v = await visita(); await q("update visitas set id = 'SUB-99999' where id = $1", [v.id]); assert.equal((await q('select 1 from visitas where id = $1', [v.id])).length, 1);
  });
  // Como la página: borra con «returning *» y manda la misma fila
  const reponer = (f) => q('insert into visitas select * from jsonb_populate_record(null::visitas, $1) returning *', [JSON.stringify(f)]);
  await caso('«Deshacer» la deja igual, también con quién la subsanó', async () => {
    await como(ana); const item = (await q("select nombre from items where tipo = 'EJECUCION' and activo order by orden limit 1"))[0].nombre;
    const id = (await q("insert into visitas (tipo, lote, respuestas) values ('EJECUCION', '7', $1) returning id", [{ [item]: 'NO' }]))[0].id;
    await como(adm); await q('update visitas set respuestas = $1 where id = $2', [{ [item]: 'SI' }, id]);
    await como(ana); const f = (await q('delete from visitas where id = $1 returning to_jsonb(visitas) j', [id]))[0].j;
    assert.equal(f.subsanado_por_id, adm); await reponer(f);
    const g = (await q('select to_jsonb(v) j from visitas v where id = $1', [id]))[0].j; delete f.actualizado; delete g.actualizado; assert.deepEqual(g, f);
  });
  await caso('«Deshacer» no sirve para cambiar la visita: vale lo del historial', async () => {
    await como(ana); const v = await visita(); const f = (await q('delete from visitas where id = $1 returning to_jsonb(visitas) j', [v.id]))[0].j;
    const g = (await reponer({ ...f, lote: '999', creado: '2020-01-01T00:00:00Z', subsanado_por: 'Beto', subsanado_por_id: beto }))[0];
    assert.deepEqual([g.id, g.lote, g.subsanado_por, g.subsanado_por_id], [v.id, '1', null, null]); assert.ok(Date.now() - g.creado < 864e5);
  });
  await caso('«Deshacer» funciona aunque ya no exista la cuenta que la subsanó', async () => {
    await como(ana); const v = (await q(FALSA, [null, ['x'], beto]))[0]; await DUENO(); await db.query('alter table visitas disable trigger user'); await q("update visitas set subsanado_por_id = $1, subsanado_por = 'Beto' where id = $2", [beto, v.id]); await db.query('alter table visitas enable trigger user');
    await como(ana); const f = (await q('delete from visitas where id = $1 returning to_jsonb(visitas) j', [v.id]))[0].j; await como(adm); await q('select admin_eliminar_usuario($1)', [beto]);
    await como(ana); const g = (await reponer(f))[0]; assert.deepEqual([g.id, g.subsanado_por, g.subsanado_por_id], [v.id, 'Beto', null]);
  });

  console.log('Autoría al eliminar una cuenta');
  await caso('sus revisiones de descripciones y filas de la Base no quedan a nombre del administrador', async () => {
    await q('update perfiles set ver_contrato = true where id = $1', [beto]); await como(beto);
    const quien = (await q("insert into lotes_desc_revision (mr) values ('PRUEBA-1') returning quien"))[0].quien;
    const b = (await q("insert into base_info (clase, texto) select clase, 'prueba seguridad' from base_info limit 1 returning id"))[0]; assert.ok(b, 'base_info sin filas de muestra');
    await como(adm); await q('select admin_eliminar_usuario($1)', [beto]); await DUENO();
    assert.deepEqual(await q("select usuario, quien from lotes_desc_revision where mr = 'PRUEBA-1'"), [{ usuario: null, quien }]);
    assert.deepEqual(await q('select usuario from base_info where id = $1', [b.id]), [{ usuario: null }]);
  });
  await caso('sus visitas no quedan como modificadas por el administrador, y se conserva quién registró y subsanó', async () => {
    await como(beto); const v = (await q(FALSA, [null, ['x'], ana]))[0]; await como(adm); await q('select admin_eliminar_usuario($1)', [beto]); await DUENO();
    assert.deepEqual(await q('select creado_por, subsanado_por_id, modificado_por, registrado_por, subsanado_por from visitas where id = $1', [v.id]),
      [{ creado_por: null, subsanado_por_id: null, modificado_por: null, registrado_por: v.registrado_por, subsanado_por: v.subsanado_por }]); assert.ok(v.subsanado_por);
  });
  await caso('una corrección de verdad del administrador sí queda firmada', async () => {
    await como(beto); const v = await visita(); await como(adm); assert.ok((await q("update visitas set observaciones = 'x' where id = $1 returning modificado_por", [v.id]))[0].modificado_por);
  });
  await caso('corregirlas sigue firmando a quien corrige, y solo el administrador oculta', async () => {
    await q('update perfiles set ver_contrato = true where id = any($1)', [[ana, beto]]); await como(beto); await q("insert into lotes_desc_revision (mr) values ('PRUEBA-1')");
    await como(ana); assert.equal((await q("update lotes_desc_revision set obs = 'x' where mr = 'PRUEBA-1' returning usuario"))[0].usuario, ana);
    assert.equal((await q("update base_info set texto = texto where id = (select id from base_info where activo limit 1) returning usuario"))[0].usuario, ana);
    await falla(() => q('update base_info set activo = false where id = (select id from base_info where activo limit 1)'), /Solo el administrador/);
  });

  console.log('Quién ve qué');
  await caso('cada uno ve lo suyo, el administrador todo y sin acceso nada', async () => {
    const TABLAS = { visitas: "(tipo, lote) values ('EJECUCION', '1')", pqrs: 'default values', revisiones: null, informes: "(fecha) values ('2001-01-01')", pendientes: "(texto) values ('x')" };
    const sin = await nueva('sinacceso@seg.test');
    for (const [t, v] of Object.entries(TABLAS)) {
      if (!v) continue;
      for (const u of [ana, beto]) { await como(u); await q(`insert into ${t} ${v}`); }
      const ve = async (u) => { await como(u); return (await q(`select 1 from ${t} where ${t === 'visitas' ? 'creado_por' : 'usuario'} = any($1)`, [[ana, beto]])).length; };
      assert.deepEqual([await ve(ana), await ve(beto), await ve(adm), await ve(sin)], [1, 1, 2, 0], t);
    }
    await DUENO(); await q("insert into lotes_desc_oficial (mr) values ('PRUEBA-1')"); await q('update perfiles set ver_contrato = (id = $1) where id = any($2)', [ana, [ana, beto]]);
    for (const [u, n] of [[ana, 1], [beto, 0], [adm, 1], [sin, 0]]) { await como(u); assert.equal((await q("select 1 from lotes_desc_oficial where mr = 'PRUEBA-1'")).length, n); }
  });
  console.log(ok + ' casos bien' + (process.exitCode ? ', con fallas' : ''));
} finally { await db.query('rollback'); await db.end(); }

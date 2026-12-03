let INC = [], ABIERTO = null, RECARGAR = null;
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

iniciar('seguimiento.html', async () => {
  const staff = ['soporte', 'administrador'].includes(me.rol);
  const [{ data: sv }, { data: ct }] = await Promise.all([db.from('servicio').select('nombre').order('nombre'), db.from('categoria').select('nombre').order('nombre')]);
  const op = (l, f) => l.map(f).join('');
  $('#main').innerHTML = `<div class="eb">Mesa de ayuda</div><h1>Seguimiento</h1><p class="sub">Busca un incidente y consulta su estado, responsable e historial.</p>
    <div class="card"><h2>Buscar incidentes</h2>
    <div class="row"><div style="flex:2"><label for="f-q">Número o texto</label><input id="f-q" placeholder="Ejemplo: 7, INC-0007, tienda lenta"></div>
    <div><label for="f-e">Estado</label><select id="f-e"><option value="">Todos</option><option value="ab">Abiertos (no cerrados)</option><option>Registrado</option><option>En atención</option><option>Resuelto</option><option>Cerrado</option></select></div>
    <div><label for="f-s">Servicio</label><select id="f-s"><option value="">Todos</option>${op(sv || [], s => `<option>${esc(s.nombre)}</option>`)}</select></div></div>
    <div class="row"><div><label for="f-c">Categoría</label><select id="f-c"><option value="">Todas</option>${op(ct || [], c => `<option>${esc(c.nombre)}</option>`)}</select></div>
    <div><label for="f-p">Prioridad</label><select id="f-p"><option value="">Todas</option><option>Baja</option><option>Media</option><option>Alta</option><option>Crítica</option></select></div>
    ${staff ? '<div><label for="f-r">Responsable</label><select id="f-r"></select></div>' : ''}
    <div><label for="f-d">Desde</label><input id="f-d" type="date"></div><div><label for="f-h">Hasta</label><input id="f-h" type="date"></div>
    <div style="flex:none;min-width:0" class="flex"><button class="btn o" id="f-x">Limpiar</button><button class="btn o" id="f-a">Actualizar</button></div></div>
    <p class="mute" id="f-n"></p><div class="scroll" id="lst"></div></div><div id="det"></div>`;

  const pintar = () => {
    const q = norm($('#f-q').value.trim()), e = $('#f-e').value, s = $('#f-s').value, c = $('#f-c').value, p = $('#f-p').value, d = $('#f-d').value, h = $('#f-h').value, rr = $('#f-r') ? $('#f-r').value : '';
    const l = INC.filter(i => (!q || String(i.id_incidente) === q.replace(/^inc-0*/, '') || norm(inc(i.id_incidente)).includes(q) || norm(`${i.descripcion} ${i.servicio?.nombre} ${i.categoria}`).includes(q))
      && (!e || (e === 'ab' ? i.estado !== 'Cerrado' : i.estado === e)) && (!s || i.servicio?.nombre === s) && (!c || i.categoria === c) && (!p || i.prioridad === p)
      && (!d || i.fecha_registro.slice(0, 10) >= d) && (!h || i.fecha_registro.slice(0, 10) <= h)
      && (!rr || (rr === 'none' ? !i.id_responsable : i.id_responsable === rr)));
    $('#f-n').textContent = `${l.length} de ${INC.length} incidente(s)${l.length > 100 ? ' · se muestran los 100 más recientes' : ''} · actualizado ${new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
    $('#lst').innerHTML = l.length ? `<table><tr><th>Incidente</th><th>Servicio</th><th>Categoría</th><th>Estado</th><th>Prioridad</th><th>Responsable</th><th>Registrado</th></tr>` +
      l.slice(0, 100).map(i => `<tr class="go" data-id="${i.id_incidente}"><td>${inc(i.id_incidente)}</td><td>${esc(i.servicio?.nombre)}</td><td>${esc(i.categoria || '—')}</td><td>${pill(i.estado)}</td><td>${esc(i.prioridad || 'Sin asignar')}</td><td>${i.id_responsable ? esc(i.resp?.nombre || 'Asignado') : 'Sin asignar'}</td><td>${fecha(i.fecha_registro)}</td></tr>`).join('') + '</table>'
      : '<p class="mute">Ningún incidente coincide con la búsqueda.</p>';
  };
  const cargar = async () => {
    const { data, error } = await db.from('incidente').select('id_incidente,estado,prioridad,categoria,descripcion,fecha_registro,id_orden_origen,id_responsable,servicio(nombre),resp:perfil!id_responsable(nombre)').order('id_incidente', { ascending: false }).limit(1000);
    if (error) return toast(error.message, true);
    INC = data;
    const r = $('#f-r');
    if (r) { const v = r.value, m = new Map(); INC.forEach(i => { if (i.id_responsable && i.resp) m.set(i.id_responsable, i.resp.nombre); });
      r.innerHTML = '<option value="">Todos</option><option value="none">Sin asignar</option>' + (me.rol === 'soporte' ? `<option value="${me.id}">Asignados a mí</option>` : [...m].map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('')); r.value = v; }
    pintar();
  };
  RECARGAR = cargar;
  document.querySelectorAll('[id^=f-]').forEach(el => { if (el.tagName !== 'BUTTON') { el.oninput = pintar; el.onchange = pintar; } });
  $('#f-x').onclick = () => { document.querySelectorAll('[id^=f-]').forEach(el => { if (el.tagName !== 'BUTTON' && el.tagName !== 'P') el.value = ''; }); pintar(); };
  $('#f-a').onclick = cargar;
  $('#lst').onclick = e => { const r = e.target.closest('tr.go'); if (r) abrir(+r.dataset.id); };
  await cargar();
  if (param('id')) abrir(+param('id'));
  refrescar(async () => {
    await cargar();
    const d = $('#det');
    if (ABIERTO && d && !d.contains(document.activeElement) && ![...d.querySelectorAll('input,textarea')].some(x => x.value)) abrir(ABIERTO, true);
  }, 20);
});

async function abrir(id, silencioso) {
  ABIERTO = id;
  const [{ data: i }, { data: ev }] = await Promise.all([
    db.from('incidente').select('*,servicio(nombre),sol:perfil!id_solicitante(nombre),resp:perfil!id_responsable(nombre)').eq('id_incidente', id).single(),
    db.from('evento_incidente').select('*,autor:perfil!id_autor(nombre)').eq('id_incidente', id).order('id_evento', { ascending: false })
  ]);
  if (!i) return toast('Consulta no disponible para este incidente.', true);
  let ped = null;
  if (i.id_orden_origen) {
    const { data: p } = await sb.schema('comercial').from('pedido').select('numero_orden').eq('id_orden_origen', i.id_orden_origen).maybeSingle();
    ped = p ? p.numero_orden : String(i.id_orden_origen);
  }
  const admin = me.rol === 'administrador', staff = admin || me.rol === 'soporte', resp = me.rol === 'soporte' && i.id_responsable === me.id;
  const op = (l, f) => (l || []).map(f).join('');
  let acc = '', tit = 'Soporte · Atención del incidente';
  const [{ data: sps }, { data: cats }] = (staff && i.estado !== 'Cerrado') ? await Promise.all([db.from('perfil').select('id,nombre').eq('rol', 'soporte'), db.from('categoria').select('nombre').order('nombre')]) : [{}, {}];
  if (i.estado === 'Registrado' && staff) {
    acc += `<div class="row"><div><label for="ca">Categoría</label><select id="ca">${op(cats, c => `<option${c.nombre === i.categoria ? ' selected' : ''}>${esc(c.nombre)}</option>`)}</select></div>
      <div><label for="pr">Prioridad</label><select id="pr"><option>Baja</option><option>Media</option><option selected>Alta</option><option>Crítica</option></select></div>
      <div><label for="rs">Responsable</label><select id="rs">${op(sps, s => `<option value="${s.id}">${esc(s.nombre)}</option>`)}</select></div></div>
      <p><button class="btn" id="a-asig">${ic('check')}Clasificar y asignar</button></p>`;
  }
  if (i.estado === 'Registrado' && resp) acc += `<p>Tienes el incidente asignado.</p><button class="btn" id="a-ini">${ic('clock')}Iniciar atención</button> `;
  if (i.estado === 'En atención' && resp) {
    const [{ data: tp }, { data: ds }] = await Promise.all([db.from('tipo_solucion').select('nombre'), db.from('destino_derivacion').select('nombre')]);
    acc += `<h3>Registrar avance</h3><div class="row"><div><label for="av-t">Tipo</label><select id="av-t"><option>Diagnóstico</option><option>Acción realizada</option><option>Derivación externa</option></select></div>
      <div><label for="av-d">Destino (solo en derivaciones)</label><select id="av-d"><option value="">—</option>${op(ds, d => `<option>${esc(d.nombre)}</option>`)}</select></div></div>
      <label for="av-x">Detalle</label><textarea id="av-x"></textarea><p><button class="btn o" id="a-av">${ic('plus')}Registrar avance</button></p>
      <h3>Registrar solución</h3><div class="row"><div><label for="st">Tipo de solución</label><select id="st">${op(tp, t => `<option>${esc(t.nombre)}</option>`)}</select></div></div>
      <label for="so">Detalle de la solución</label><textarea id="so"></textarea><label for="co">Comprobaciones realizadas</label><input id="co"><p><button class="btn" id="a-sol">${ic('check')}Registrar solución</button></p>`;
  }
  if (i.estado === 'Resuelto' && i.id_solicitante === me.id) {
    tit = 'Verificación de la solución';
    acc += `<label for="ob">Observación (obligatoria si rechazas)</label><input id="ob"><p class="flex"><button class="btn" id="a-ok">${ic('check')}Confirmar solución</button><button class="btn o" id="a-no">${ic('x')}Rechazar solución</button></p>`;
  }
  if (i.estado === 'Resuelto' && resp) acc += `<button class="btn" id="a-cer">${ic('check')}Cerrar incidente</button>`;
  if (admin && i.id_responsable && i.estado !== 'Cerrado') acc += `<h3>Reasignar responsable</h3><div class="row"><div><label for="ra-r">Nuevo responsable</label><select id="ra-r">${op(sps, s => `<option value="${s.id}">${esc(s.nombre)}</option>`)}</select></div>
      <div style="flex:2"><label for="ra-m">Motivo</label><input id="ra-m"></div></div><p><button class="btn o" id="a-rea">${ic('user')}Reasignar</button></p>`;

  $('#det').innerHTML = `<div class="g2"><div><div class="card"><h2 class="flex">${ic('history')}${inc(i.id_incidente)} ${pill(i.estado)}</h2>
    <div class="stats"><div class="st"><small>Servicio afectado</small><b>${esc(i.servicio?.nombre)}</b></div><div class="st"><small>Categoría</small><b>${esc(i.categoria || '—')}</b></div><div class="st"><small>Prioridad</small><b>${esc(i.prioridad || 'Sin asignar')}</b></div>
    <div class="st"><small>Solicitante</small><b>${i.id_solicitante === me.id ? 'Tú' : esc(i.sol?.nombre || '—')}</b></div><div class="st"><small>Responsable</small><b>${i.id_responsable ? esc(i.resp?.nombre || 'Asignado') : 'Aún sin asignar'}</b></div></div>
    <b>Descripción</b><p>${esc(i.descripcion)}</p>
    ${ped ? `<div class="link"><div class="flex">${ic('link')}<div><small>Pedido vinculado</small><b>${esc(ped)}</b></div></div><button class="btn o" id="vp">${ic('arrow')}Ver pedido</button></div>` : ''}</div>
    ${acc ? `<div class="card"><h2>${tit}</h2>${acc}</div>` : ''}</div>
    <div class="card"><h2>Historial de atención</h2><ul class="tl">${ev.map(e => `<li>${ic(e.accion === 'Registro' ? 'plus' : 'user')}<div><b>${esc(e.accion)}</b><small>${esc(e.autor?.nombre || '—')} · ${fecha(e.fecha_evento)}</small>${e.detalle ? `<small>${esc(e.detalle)}</small>` : ''}</div></li>`).join('')}</ul></div></div>`;
  if (!silencioso) $('#det').scrollIntoView({ behavior: 'smooth' });

  const run = async (fn, args, ok) => { const { error } = await db.rpc(fn, args); if (error) return toast(error.message, true); toast(ok); if (RECARGAR) await RECARGAR(); abrir(id); };
  const on = (s, f) => { const el = $(s); if (el) el.onclick = f; };
  on('#vp', () => location.href = 'pedidos.html?q=' + encodeURIComponent(ped));
  on('#a-asig', () => run('clasificar_asignar_incidente', { p_id_incidente: id, p_categoria: $('#ca').value, p_prioridad: $('#pr').value, p_id_responsable: $('#rs').value }, 'Clasificación guardada.'));
  on('#a-ini', () => run('iniciar_atencion', { p_id_incidente: id }, 'Atención iniciada.'));
  on('#a-av', () => run('registrar_avance', { p_id_incidente: id, p_tipo: $('#av-t').value, p_detalle: $('#av-x').value, p_destino: $('#av-d').value || null }, 'Avance registrado.'));
  on('#a-sol', () => run('registrar_solucion', { p_id_incidente: id, p_solucion: $('#so').value, p_comprobaciones: $('#co').value, p_tipo: $('#st').value }, 'Solución registrada.'));
  on('#a-ok', () => run('verificar_solucion', { p_id_incidente: id, p_confirma: true, p_observacion: $('#ob').value || null }, 'Solución confirmada.'));
  on('#a-no', () => run('verificar_solucion', { p_id_incidente: id, p_confirma: false, p_observacion: $('#ob').value || null }, 'Solución rechazada.'));
  on('#a-cer', () => run('cerrar_incidente', { p_id_incidente: id }, 'Incidente cerrado.'));
  on('#a-rea', () => run('reasignar_incidente', { p_id_incidente: id, p_id_responsable: $('#ra-r').value, p_motivo: $('#ra-m').value }, 'Responsable reasignado.'));
}

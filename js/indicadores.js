iniciar('indicadores.html', async () => {
  if (me.rol !== 'administrador') { $('#main').innerHTML = '<h1>Acceso restringido</h1><p class="sub">El panel está disponible para el administrador.</p>'; return; }
  const [{ data: sv }, { data: ct }] = await Promise.all([db.from('servicio').select('id_servicio,nombre').order('nombre'), db.from('categoria').select('nombre').order('nombre')]);
  const op = (l, f) => l.map(f).join('');
  const dur = s => s == null ? '—' : s < 90 ? Math.round(s) + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : s < 172800 ? (s / 3600).toFixed(1) + ' h' : (s / 86400).toFixed(1) + ' d';
  const sem = s => s.slice(8, 10) + '/' + s.slice(5, 7);
  $('#main').innerHTML = `<div class="top2"><div><div class="eb">Panel administrativo</div><h1>Panel de incidentes</h1><p class="sub">Atención, tiempos y carga del equipo de soporte.</p></div>
    <div class="datos"><small>Datos al</small><b id="fa">—</b></div></div>
    <div class="card"><div class="row"><div><label for="f-d">Desde</label><input id="f-d" type="date"></div><div><label for="f-h">Hasta</label><input id="f-h" type="date"></div>
    <div><label for="f-s">Servicio</label><select id="f-s"><option value="">Todos</option>${op(sv || [], s => `<option value="${s.id_servicio}">${esc(s.nombre)}</option>`)}</select></div>
    <div><label for="f-c">Categoría</label><select id="f-c"><option value="">Todas</option>${op(ct || [], c => `<option>${esc(c.nombre)}</option>`)}</select></div>
    <div><label for="f-p">Prioridad</label><select id="f-p"><option value="">Todas</option><option>Baja</option><option>Media</option><option>Alta</option><option>Crítica</option></select></div>
    <div style="flex:none;min-width:0"><button class="btn" id="f-go">${ic('search')}Actualizar</button></div></div></div><div id="ind"></div><div id="com"></div>`;
  const kpi = (t, v, d) => `<div class="kpi${d ? ' dest' : ''}"><small>${t}</small><b>${v}</b></div>`;
  const cargar = async () => {
    const d = $('#f-d').value || null, h = $('#f-h').value || null, s = $('#f-s').value, c = $('#f-c').value || null, p = $('#f-p').value || null;
    const [a, b] = await Promise.all([db.rpc('panel_incidentes', { p_desde: d, p_hasta: h, p_servicio: s ? +s : null, p_categoria: c, p_prioridad: p }), db.rpc('indicadores_comerciales', { p_desde: d, p_hasta: h })]);
    if (a.error) $('#ind').innerHTML = `<div class="card"><p class="mute">${esc(a.error.message)}</p></div>`;
    else { const x = a.data; $('#fa').textContent = new Date(x.generado_en).toLocaleDateString('es-PE');
      $('#ind').innerHTML = `<div class="kpis">${kpi('Incidentes', x.total, 1)}${kpi('Abiertos', x.abiertos)}${kpi('Sin asignar', x.sin_asignar)}${kpi('Cerrados', x.total ? Math.round(x.cerrados * 100 / x.total) + ' %' : '—')}${kpi('Hasta iniciar atención', dur(x.seg_atencion))}${kpi('Hasta la solución', dur(x.seg_solucion))}</div>
        <div class="g2c"><div class="card"><h3>Incidentes registrados y cerrados por semana</h3>${lineas([{ n: 'Registrados', c: COL[0], v: x.semanas.map(w => w.registrados) }, { n: 'Cerrados', c: COL[1], v: x.semanas.map(w => w.cerrados) }], x.semanas.map(w => sem(w.semana)))}</div>
        <div class="card"><h3>Por estado</h3>${dona(x.por_estado, 'incidentes')}</div></div>
        <div class="g2e"><div class="card"><h3>Por servicio</h3>${barras(x.por_servicio, COL[2])}</div><div class="card"><h3>Por categoría</h3>${barras(x.por_categoria, COL[0])}</div></div>
        <div class="g2e"><div class="card"><h3>Por prioridad</h3>${dona(x.por_prioridad, 'incidentes')}</div><div class="card"><h3>Casos abiertos por responsable</h3>${barras(x.por_responsable, COL[1])}</div></div>
        <div class="card"><h3>Casos abiertos más antiguos</h3><div class="scroll"><table><tr><th>Incidente</th><th>Servicio</th><th>Estado</th><th>Prioridad</th><th>Registrado</th></tr>` +
        (x.antiguos.map(i => `<tr class="go" data-id="${i.id_incidente}"><td>${inc(i.id_incidente)}</td><td>${esc(i.servicio)}</td><td>${pill(i.estado)}</td><td>${esc(i.prioridad)}</td><td>${fecha(i.fecha_registro)}</td></tr>`).join('') || '<tr><td colspan="5" class="mute">No hay casos abiertos.</td></tr>') +
        `</table></div></div><p class="mute">Generado: ${fecha(x.generado_en)}. El cumplimiento de SLA no se calcula porque sus reglas aún no están definidas.</p>`; }
    if (b.error) $('#com').innerHTML = `<div class="card"><h2>Contexto comercial</h2><p class="mute">${esc(b.error.message)}</p></div>`;
    else { const y = b.data, c2 = y.control, pm = {};
      y.ventas.forEach(v => { pm[v.periodo] = (pm[v.periodo] || 0) + Number(v.importe); });
      const per = Object.keys(pm).sort();
      $('#com').innerHTML = `<h2 style="margin-top:1.4rem">Contexto comercial del corte</h2><div class="kpis">${kpi('Pedidos', c2.pedidos, 1)}${kpi('Líneas', c2.lineas)}${kpi('Unidades', c2.unidades)}${kpi('Importe asignado', sol(c2.importe))}</div>
        <div class="g2c"><div class="card"><h3>Ventas asignadas por mes (PAGADO y REEMBOLSO_PARCIAL)</h3>${lineas([{ n: 'Importe', c: COL[0], v: per.map(k => Math.round(pm[k])) }], per)}</div>
        <div class="card"><h3>Pedidos por estado</h3>${dona(Object.fromEntries(y.por_estado.map(e => [e.estado_financiero, e.pedidos])), 'pedidos')}</div></div>
        <p class="mute">Cifras de control del corte (importe asignado a las líneas). Procedencia: ${y.corte ? esc(y.corte.origen) + ', corte del ' + fdia(y.corte.fecha_corte) : '—'}.</p>`; }
  };
  $('#f-go').onclick = cargar;
  $('#main').onclick = e => { const r = e.target.closest('tr.go'); if (r) location.href = 'seguimiento.html?id=' + r.dataset.id; };
  cargar(); refrescar(cargar, 30);
});

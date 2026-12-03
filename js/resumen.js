iniciar('resumen.html', async () => {
  const { data } = await db.from('incidente').select('id_incidente,estado,fecha_registro,servicio(nombre)').order('id_incidente', { ascending: false });
  const l = data || [], n = e => l.filter(i => i.estado === e).length;
  $('#main').innerHTML = `<div class="eb">Mesa de ayuda</div><h1>Resumen</h1><p class="sub">Estado actual de los incidentes que puedes consultar.</p>
    <div class="stats">${['Registrado','En atención','Resuelto','Cerrado'].map(e => `<div class="st"><small>${e}</small><b style="font-size:1.5rem">${n(e)}</b></div>`).join('')}</div>
    <div class="card"><h2>Incidentes recientes</h2><div class="scroll">${l.length ? `<table><tr><th>Incidente</th><th>Servicio</th><th>Estado</th><th>Registrado</th></tr>` +
    l.slice(0, 6).map(i => `<tr class="go" data-id="${i.id_incidente}"><td>${inc(i.id_incidente)}</td><td>${esc(i.servicio?.nombre)}</td><td>${pill(i.estado)}</td><td>${fecha(i.fecha_registro)}</td></tr>`).join('') + '</table>' : '<p class="mute">Aún no hay incidentes. Usa Registrar incidente para crear el primero.</p>'}</div></div>`;
  $('#main').onclick = e => { const r = e.target.closest('tr.go'); if (r) location.href = 'seguimiento.html?id=' + r.dataset.id; };
});

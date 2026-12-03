iniciar('continuidad.html', async () => {
  if (me.rol !== 'administrador') { $('#main').innerHTML = '<h1>Acceso restringido</h1><p class="sub">La continuidad operativa la gestiona el administrador.</p>'; return; }
  const [{ data: comp }, { data: res }, { data: pru }] = await Promise.all([
    db.from('componente').select('*').order('id_componente'),
    db.from('respaldo').select('*').order('id_respaldo', { ascending: false }),
    db.from('prueba_recuperacion').select('*').order('id_prueba', { ascending: false })]);
  const cn = id => (comp.find(c => c.id_componente === id) || {}).nombre || id;
  const mb = n => n ? (n / 1048576).toFixed(2) + ' MB' : '—';
  const sl = (id, l) => `<select id="${id}">${l.map(x => `<option>${x}</option>`).join('')}</select>`;
  const iso = id => new Date($(id).value).toISOString();
  const opts = l => l.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('');
  $('#main').innerHTML = `<div class="eb">Panel administrativo</div><h1>Continuidad operativa</h1><p class="sub">Respaldos y pruebas de recuperación ejecutados fuera del portal.</p>
    <div class="link"><div class="flex">${ic('clock')}<div><b>Registrar no equivale a demostrar la recuperación</b><small>La restauración se ejecuta en un entorno de ensayo; aquí solo se guarda su resultado y la referencia de la evidencia.</small></div></div></div>
    <div class="card"><h2>Respaldos registrados</h2><div class="scroll"><table><tr><th>N.º</th><th>Componente</th><th>Herramienta</th><th>Fecha</th><th>Archivo</th><th class="r">Tamaño</th><th>Verificación</th></tr>` +
    ((res || []).map(r => `<tr><td>${r.id_respaldo}</td><td>${esc(cn(r.id_componente))}</td><td>${esc(r.herramienta)}</td><td>${fecha(r.fecha_respaldo)}</td><td>${esc(r.archivo)}</td><td class="r">${mb(r.tamano_bytes)}</td><td>${esc(r.verificacion)}</td></tr>`).join('') || '<tr><td colspan="7" class="mute">Aún no hay respaldos registrados.</td></tr>') +
    `</table></div></div><div class="card"><h2>Pruebas de recuperación</h2><div class="scroll"><table><tr><th>N.º</th><th>Respaldo</th><th>Componente</th><th>Entorno</th><th>Responsable</th><th>Inicio – fin</th><th>Resultado</th><th>Evidencia</th></tr>` +
    ((pru || []).map(p => `<tr title="${esc(p.observaciones)}"><td>${p.id_prueba}</td><td>#${p.id_respaldo}</td><td>${esc(cn(p.id_componente))}</td><td>${esc(p.entorno)}</td><td>${esc(p.responsable)}</td><td>${fecha(p.fecha_inicio)} – ${fecha(p.fecha_fin)}</td><td><span class="pill ${p.resultado === 'Satisfactoria' ? 'ok' : 'w'}">${esc(p.resultado)}</span></td><td>${esc(p.evidencia)}</td></tr>`).join('') || '<tr><td colspan="8" class="mute">Aún no hay pruebas registradas.</td></tr>') +
    `</table></div></div>
    <div class="card"><h2>Registrar respaldo</h2><div class="row"><div><label for="r-c">Componente</label><select id="r-c">${opts(comp.map(c => [c.id_componente, c.nombre]))}</select></div>
    <div><label for="r-h">Herramienta</label>${sl('r-h', ['BACKUP DATABASE (SQL Server)', 'pg_dump (PostgreSQL)', 'Exportación a CSV', 'Copia manual de archivos'])}</div><div><label for="r-f">Fecha y hora</label><input id="r-f" type="datetime-local"></div></div>
    <div class="row"><div><label for="r-a">Archivo o ubicación</label><input id="r-a" placeholder="Ejemplo: DW_Quizaaro.bak"></div><div><label for="r-t">Tamaño en bytes (opcional)</label><input id="r-t" type="number" min="1"></div>
    <div><label for="r-v">Verificación del respaldo</label>${sl('r-v', ['RESTORE VERIFYONLY correcto', 'Huella SHA-256 registrada', 'Conteos comparados con el origen', 'Sin verificación adicional'])}</div></div><p><button class="btn" id="r-go">${ic('check')}Registrar respaldo</button></p></div>
    <div class="card"><h2>Registrar prueba de recuperación</h2><div class="row"><div><label for="p-r">Respaldo utilizado</label><select id="p-r">${opts((res || []).map(r => [r.id_respaldo, `#${r.id_respaldo} · ${cn(r.id_componente)} · ${fecha(r.fecha_respaldo)}`]))}</select></div>
    <div><label for="p-e">Entorno de ensayo</label>${sl('p-e', ['SQL Server local aislado', 'PostgreSQL local aislado', 'Entorno de ensayo en la nube'])}</div><div><label for="p-u">Responsable de ejecución</label><input id="p-u"></div></div>
    <div class="row"><div><label for="p-i">Inicio</label><input id="p-i" type="datetime-local"></div><div><label for="p-n">Fin</label><input id="p-n" type="datetime-local"></div>
    <div><label for="p-s">Resultado</label><select id="p-s"><option>Satisfactoria</option><option>Parcial</option><option>Fallida</option></select></div></div>
    <label for="p-o">Resultado observado</label><textarea id="p-o"></textarea><label for="p-x">Referencia de la evidencia</label><input id="p-x" placeholder="Ejemplo: Figura 14 del informe, o ruta del archivo de capturas">
    <p><button class="btn" id="p-go">${ic('check')}Registrar prueba</button></p></div>`;
  const enviar = async (fn, args) => { const { error } = await db.rpc(fn, args); if (error) return toast(error.message, true); toast('Registro guardado.'); setTimeout(() => location.reload(), 700); };
  $('#r-go').onclick = () => { if (!$('#r-f').value) return toast('Indique la fecha y hora del respaldo.', true);
    enviar('registrar_respaldo', { p_componente: +$('#r-c').value, p_herramienta: $('#r-h').value, p_fecha: iso('#r-f'), p_archivo: $('#r-a').value, p_tamano: $('#r-t').value ? +$('#r-t').value : null, p_verificacion: $('#r-v').value }); };
  $('#p-go').onclick = () => { if (!$('#p-r').value) return toast('Registre primero un respaldo.', true); if (!$('#p-i').value || !$('#p-n').value) return toast('Indique las fechas de inicio y fin.', true);
    enviar('registrar_prueba_recuperacion', { p_respaldo: +$('#p-r').value, p_entorno: $('#p-e').value, p_responsable: $('#p-u').value, p_inicio: iso('#p-i'), p_fin: iso('#p-n'), p_resultado: $('#p-s').value, p_observaciones: $('#p-o').value, p_evidencia: $('#p-x').value }); };
});

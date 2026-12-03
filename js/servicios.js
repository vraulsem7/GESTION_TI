iniciar('servicios.html', async () => {
  const admin = me.rol === 'administrador';
  const [{ data: sv }, { data: sps }] = await Promise.all([
    db.from('servicio').select('id_servicio,nombre,descripcion,disponible,id_responsable,resp:perfil!id_responsable(nombre)').order('id_servicio'),
    admin ? db.from('perfil').select('id,nombre').eq('rol', 'soporte') : Promise.resolve({ data: [] })
  ]);
  const L = sv || [];
  $('#main').innerHTML = `<div class="eb">Catálogo</div><h1>Servicios</h1><p class="sub">Servicios de TI incluidos en el prototipo y sus responsables.</p>
    <div class="card"><div class="scroll"><table><tr><th>N.º</th><th>Servicio</th><th>Descripción</th><th>Responsable</th><th>Disponibilidad</th>${admin ? '<th></th>' : ''}</tr>` +
    L.map((s, i) => `<tr><td>${s.id_servicio}</td><td><b>${esc(s.nombre)}</b></td><td>${esc(s.descripcion)}</td><td>${esc(s.resp?.nombre || 'Sin asignar')}</td><td><span class="pill ${s.disponible ? 'ok' : 'w'}">${s.disponible ? 'Disponible' : 'No disponible'}</span></td>
      ${admin ? `<td class="flex"><button class="btn o ed" data-i="${i}">Editar</button><button class="btn o tg" data-i="${i}">Cambiar disponibilidad</button></td>` : ''}</tr>`).join('') + `</table></div></div>` +
    (admin ? `<div class="card"><h2 id="ft">Agregar servicio</h2><input type="hidden" id="sid"><div class="row"><div><label for="nn">Nombre</label><input id="nn"></div><div><label for="nd">Descripción</label><input id="nd"></div>
      <div><label for="nr">Responsable</label><select id="nr"><option value="">Sin asignar</option>${(sps || []).map(s => `<option value="${s.id}">${esc(s.nombre)}</option>`).join('')}</select></div></div>
      <p><button class="btn" id="na">${ic('check')}Guardar servicio</button></p><p class="mute">Los servicios no se eliminan: se marcan como no disponibles para conservar la relación con sus incidentes.</p></div>` : '<p class="mute">Solo el administrador puede modificar el catálogo.</p>');
  const hecho = error => { if (error) return toast(error.message, true); location.reload(); };
  document.querySelectorAll('.tg').forEach(b => b.onclick = async () => { const s = L[+b.dataset.i];
    hecho((await db.from('servicio').update({ disponible: !s.disponible }).eq('id_servicio', s.id_servicio)).error); });
  document.querySelectorAll('.ed').forEach(b => b.onclick = () => { const s = L[+b.dataset.i];
    $('#sid').value = s.id_servicio; $('#nn').value = s.nombre; $('#nd').value = s.descripcion || ''; $('#nr').value = s.id_responsable || '';
    $('#ft').textContent = 'Editar servicio ' + s.id_servicio; $('#nn').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  const na = $('#na');
  if (na) na.onclick = async () => {
    if (!$('#nn').value.trim()) return toast('El nombre del servicio es obligatorio.', true);
    const f = { nombre: $('#nn').value.trim(), descripcion: $('#nd').value.trim() || null, id_responsable: $('#nr').value || null };
    hecho((await ($('#sid').value ? db.from('servicio').update(f).eq('id_servicio', +$('#sid').value) : db.from('servicio').insert(f))).error);
  };
});

iniciar('registrar.html', async () => {
  let ped = null; // pedido vinculado: { id, num }
  const { data: sv } = await db.from('servicio').select('id_servicio,nombre').eq('disponible', true).order('nombre');
  const { data: ct } = await db.from('categoria').select('nombre').order('nombre');
  $('#main').innerHTML = `<div class="eb">Mesa de ayuda</div><h1>Registrar incidente</h1><p class="sub">Indica qué servicio está afectado y qué ocurrió.</p>
  <div class="g2"><div class="card"><h2>Datos del incidente</h2><div class="row">
    <div><label>Solicitante</label><input value="${esc(me.nombre)}" readonly></div>
    <div><label for="sv">Servicio afectado</label><select id="sv">${(sv || []).map(s => `<option value="${s.id_servicio}">${esc(s.nombre)}</option>`).join('')}</select></div>
    <div><label for="ct">Categoría del problema</label><select id="ct">${(ct || []).map(c => `<option>${esc(c.nombre)}</option>`).join('')}</select></div></div>
    <label for="ds">Descripción</label><textarea id="ds" placeholder="Describe el error y cuándo apareció"></textarea>
    <label>¿El incidente está relacionado con un pedido?</label>
    <div class="flex" style="flex-wrap:wrap;gap:1.2rem">
      <label class="flex" style="font-weight:500;margin:0"><input type="radio" name="rel" value="no" checked style="width:auto">No, es un incidente aparte</label>
      <label class="flex" style="font-weight:500;margin:0"><input type="radio" name="rel" value="si" style="width:auto">Sí, está relacionado con un pedido</label></div>
    <div id="bp" hidden><div id="pv"></div><div id="bus"></div></div>
    <div class="flex" style="margin-top:1rem"><button class="btn o" id="ca">${ic('x')}Cancelar</button><button class="btn" id="gu">${ic('check')}Guardar incidente</button></div></div>
    <div class="card"><h2>Qué incluir</h2><div class="tip">${ic('box')}<div><b>Pantalla afectada</b>Indica dónde ocurrió el problema.</div></div>
    <div class="tip">${ic('clock')}<div><b>Síntoma observado</b>Describe el error y cuándo apareció.</div></div>
    <div class="tip">${ic('link')}<div><b>Pedido relacionado</b>Elige Sí y busca por número, fecha, estado o producto. Elige No para registrarlo sin pedido.</div></div></div></div>`;

  const rel = () => document.querySelector('input[name=rel]:checked').value;
  const quitar = () => { ped = null; $('#pv').innerHTML = ''; };
  const vincular = r => {
    ped = { id: r.id_orden_origen, num: r.numero_orden };
    $('#pv').innerHTML = `<div class="link"><div class="flex">${ic('link')}<div><b>Pedido vinculado: ${esc(r.numero_orden)}</b><small>ID ${esc(r.id_orden_origen)} · ${fdia(r.fecha_pedido)} · ${esc(r.estado_financiero)} · ${r.lineas} línea(s) · ${sol(r.total)}</small></div></div><button class="btn o" id="qp" type="button">${ic('x')}Quitar pedido</button></div>`;
    $('#qp').onclick = quitar;
    $('#pv').scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  await montarBuscador('#bus', vincular, 'Vincular');
  document.querySelectorAll('input[name=rel]').forEach(r => r.onchange = () => { $('#bp').hidden = rel() === 'no'; if (rel() === 'no') quitar(); });
  $('#ca').onclick = () => location.href = 'resumen.html';
  $('#gu').onclick = async () => {
    if (rel() === 'si' && !ped) return toast('Busca y vincula un pedido, o elige "No, es un incidente aparte".', true);
    const { data, error } = await db.rpc('registrar_incidente', { p_id_servicio: +$('#sv').value, p_descripcion: $('#ds').value, p_id_orden: rel() === 'si' ? ped.id : null, p_categoria: $('#ct').value });
    if (error) return toast(error.message, true);
    location.href = 'seguimiento.html?id=' + data;
  };

  // Si se llega desde Pedidos históricos, el pedido llega preseleccionado
  const idp = param('id');
  if (idp) {
    document.querySelector('input[name=rel][value=si]').checked = true; $('#bp').hidden = false;
    const { data } = await db.rpc('buscar_pedido', { p_busqueda: idp });
    if (data) vincular({ ...data.pedido, lineas: data.lineas.length, total: data.lineas.reduce((s, l) => s + Number(l.total_orden_asignado || 0), 0) });
  }
});

iniciar('pedidos.html', async () => {
  const pre = param('q');
  const { data: corte } = await db.rpc('info_corte');
  $('#main').innerHTML = `<div class="eb">Consulta comercial</div><h1>Pedidos históricos</h1><p class="sub">Busca por número, fecha, estado o producto, y vincula el pedido a un incidente.</p>
  <div class="g2"><div><div class="card"><h2>Buscar pedidos</h2><div id="bus"></div></div><div id="res"></div></div>
  <div class="card"><h2>Procedencia del corte</h2>${corte ? `<div class="tip">${ic('box')}<div><b>Origen</b>${esc(corte.origen)}</div></div>
    <div class="tip">${ic('clock')}<div><b>Corte de datos</b>${fdia(corte.fecha_corte)}</div></div>
    <div class="tip">${ic('check')}<div><b>Publicado en el portal</b>${fdia(corte.fecha_publicacion)}</div></div><p class="mute">${esc(corte.observacion)}</p>` : '<p class="mute">Sin información de procedencia disponible.</p>'}</div></div>`;

  const detalle = async ref => {
    const { data, error } = await db.rpc('buscar_pedido', { p_busqueda: ref });
    if (error) { $('#res').innerHTML = ''; return toast(error.message, true); }
    const p = data.pedido, L = data.lineas, tot = L.reduce((s, l) => s + Number(l.total_orden_asignado || 0), 0);
    $('#res').innerHTML = `<div class="card"><h2 class="flex">${ic('box')}Pedido ${esc(p.numero_orden)} <span class="pill ok">${esc(p.estado_financiero)}</span></h2>
      <div class="stats"><div class="st"><small>ID de origen</small><b>${esc(p.id_orden_origen)}</b></div><div class="st"><small>Fecha de pedido</small><b>${fdia(p.fecha_pedido)}</b></div>
      <div class="st"><small>Moneda</small><b>${esc(p.moneda)}</b></div><div class="st"><small>Total del pedido</small><b>${sol(tot)}</b></div></div>
      <h3>Líneas del pedido</h3><div class="scroll"><table><tr><th>Producto y variante</th><th class="r">Cant.</th><th class="r">Precio unitario</th><th class="r">Total asignado</th></tr>` +
      L.map(l => `<tr><td><b>${esc(l.nombre_producto)}</b><br><span class="mute">${esc(l.nombre_variante)}</span></td><td class="r">${esc(l.cantidad)}</td><td class="r">${sol(l.precio_unitario)}</td><td class="r">${sol(l.total_orden_asignado)}</td></tr>`).join('') +
      `</table></div><p class="mute">Consulta de solo lectura.${corte ? ` Procedencia: ${esc(corte.origen)}; corte del ${fdia(corte.fecha_corte)}.` : ''}</p>
      <button class="btn" id="vin">${ic('plus')}Registrar incidente con este pedido</button></div>`;
    $('#vin').onclick = () => location.href = `registrar.html?num=${encodeURIComponent(p.numero_orden)}&id=${p.id_orden_origen}`;
    $('#res').scrollIntoView({ behavior: 'smooth' });
  };

  const b = await montarBuscador('#bus', r => detalle(String(r.id_orden_origen)), 'Ver pedido');
  if (pre) { if (b) b.poner(pre); detalle(pre); }
});

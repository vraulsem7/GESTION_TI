// Buscador de pedidos reutilizable: lo usan Pedidos históricos y Registrar incidente.
// montarBuscador('#caja', pedido => {...}, 'Texto del botón') dibuja los filtros y la lista de resultados.
async function montarBuscador(sel, alElegir, etiqueta) {
  const c = $(sel);
  const { data: cat, error } = await db.rpc('catalogo_pedidos');
  if (error) { c.innerHTML = `<p class="mute">${esc(error.message)}</p>`; return null; }
  c.innerHTML = `<div class="row"><div><label for="b-t">Número de pedido o ID de origen</label><input id="b-t" placeholder="Ejemplo: QUIZ10 o 60842"></div>
    <div><label for="b-p">Producto</label><input id="b-p" placeholder="Ejemplo: Collar"></div></div>
    <div class="row"><div><label for="b-d">Desde</label><input id="b-d" type="date" min="${esc(cat.desde)}" max="${esc(cat.hasta)}"></div>
    <div><label for="b-h">Hasta</label><input id="b-h" type="date" min="${esc(cat.desde)}" max="${esc(cat.hasta)}"></div>
    <div><label for="b-e">Estado financiero</label><select id="b-e"><option value="">Todos</option>${(cat.estados || []).map(e => `<option>${esc(e)}</option>`).join('')}</select></div>
    <div style="flex:none;min-width:0"><button class="btn" id="b-go" type="button">${ic('search')}Buscar</button></div></div><div id="b-r"></div>`;
  const v = id => $('#' + id).value.trim() || null;
  const buscar = async () => {
    const { data, error } = await db.rpc('buscar_pedidos', { p_texto: v('b-t'), p_desde: v('b-d'), p_hasta: v('b-h'), p_estado: v('b-e'), p_producto: v('b-p') });
    if (error) { $('#b-r').innerHTML = ''; return toast(error.message, true); }
    const l = data.resultados;
    $('#b-r').innerHTML = l.length ? `<p class="mute">Mostrando ${l.length} de ${data.total} coincidencia(s)${data.total > l.length ? '; afina los filtros para ver el resto' : ''}.</p>
      <div class="scroll"><table><tr><th>Pedido</th><th>Fecha</th><th>Estado</th><th class="r">Líneas</th><th class="r">Total</th><th></th></tr>` +
      l.map((r, i) => `<tr><td><b>${esc(r.numero_orden)}</b></td><td>${fdia(r.fecha_pedido)}</td><td>${esc(r.estado_financiero)}</td><td class="r">${r.lineas}</td><td class="r">${sol(r.total)}</td>
        <td class="r"><button class="btn o" type="button" data-i="${i}">${esc(etiqueta || 'Ver')}</button></td></tr>`).join('') + '</table></div>'
      : '<p class="mute">No se encontraron pedidos con esos criterios.</p>';
    $('#b-r').querySelectorAll('button[data-i]').forEach(b => b.onclick = () => alElegir(l[+b.dataset.i]));
  };
  $('#b-go').onclick = buscar;
  c.querySelectorAll('input').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') buscar(); });
  return { buscar, poner: t => { $('#b-t').value = t; } };
}

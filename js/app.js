// Código compartido por todas las páginas: conexión, ayudas, menú y control de sesión
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const P = {diamond:'M6 3h12l4 6-10 12L2 9zM2 9h20',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',search:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3',plus:'M12 5v14M5 12h14',history:'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6 8-6s8 2 8 6',moon:'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',link:'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',box:'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',arrow:'M5 12h14M13 6l6 6-6 6',check:'M5 12l5 5 9-9',x:'M6 6l12 12M18 6L6 18',clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2'};
const ic = n => `<svg viewBox="0 0 24 24"><path d="${P[n]}"/></svg>`;
const fecha = v => v ? new Date(v).toLocaleString('es-PE', {dateStyle:'medium', timeStyle:'short'}) : '—';
const fdia = v => v ? new Date(v + 'T12:00:00').toLocaleDateString('es-PE', {day:'numeric', month:'short', year:'numeric'}) : '—';
const sol = n => 'S/ ' + Number(n || 0).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
const inc = n => 'INC-' + String(n).padStart(4, '0');
const pill = e => `<span class="pill ${e==='Cerrado'||e==='Resuelto'?'ok':e==='En atención'?'w':''}">${esc(e)}</span>`;
const ROL = {personal:'Personal', soporte:'Soporte', administrador:'Administrador'};
const param = k => new URLSearchParams(location.search).get(k);

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const db = sb.schema('soporte');
let me = null;

function toast(m, err) {
  const t = $('#toast'); t.textContent = m; t.className = err ? 'err' : ''; t.style.display = 'block';
  clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', 5000);
}
function tema(oscuro) {
  document.documentElement.dataset.theme = oscuro ? 'dark' : '';
  try { localStorage.setItem('tema', oscuro ? 'dark' : ''); } catch (e) {}
  const s = $('#th span'); if (s) s.textContent = oscuro ? 'Modo claro' : 'Modo oscuro';
}

// Menú lateral: para agregar una vista nueva, añade una fila aquí
const MENU = [['resumen.html','Resumen','grid'], ['pedidos.html','Pedidos históricos','search','c'], ['registrar.html','Registrar incidente','plus'], ['seguimiento.html','Seguimiento','history'], ['servicios.html','Servicios','box'], ['indicadores.html','Indicadores','grid','a'], ['continuidad.html','Continuidad','clock','a'], ['usuarios.html','Usuarios','user','a']];
const visible = m => !m[3] || (m[3] === 'a' ? me.rol === 'administrador' : me.permiso_comercial);

// Verifica la sesión, dibuja el marco del portal y ejecuta la vista de la página
async function iniciar(activa, vista) {
  const { data } = await sb.auth.getSession();
  if (!data.session) { location.href = 'index.html'; return; }
  const { data: p } = await db.from('perfil').select('*').eq('id', data.session.user.id).single();
  if (!p) { await sb.auth.signOut(); location.href = 'index.html'; return; }
  if (!p.activo) { await sb.auth.signOut(); alert('Tu cuenta está desactivada. Consulta con el administrador.'); location.href = 'index.html'; return; }
  me = p;
  $('#app').innerHTML = `<div class="shell"><aside><div class="logo"><div class="mk">${ic('diamond')}</div><div><b>Quizaaro</b><small>Portal de soporte</small></div></div>
    <p class="lbl">Espacio de trabajo</p>${MENU.filter(visible).map(m => `<a class="nv${m[0]===activa?' on':''}" href="${m[0]}">${ic(m[2])}${m[1]}</a>`).join('')}</aside>
    <div><div class="top"><span class="crumb">Operaciones / Soporte</span><span class="acc"><span class="chip">${ic('user')}${ROL[me.rol]} · ${esc(me.nombre)}</span>
    <button class="btn o" id="th">${ic('moon')}<span>Modo oscuro</span></button><button class="btn o" id="out">Salir</button></span></div><main id="main"></main></div></div>`;
  let osc = false; try { osc = localStorage.getItem('tema') === 'dark'; } catch (e) {}
  tema(osc);
  $('#th').onclick = () => tema(document.documentElement.dataset.theme !== 'dark');
  $('#out').onclick = async () => { await sb.auth.signOut(); location.href = 'index.html'; };
  await vista();
}

// Actualiza una vista cada cierto tiempo, sin interrumpir si la persona está escribiendo
function refrescar(fn, seg) {
  setInterval(() => { if (document.hidden) return; const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; fn(); }, (seg || 20) * 1000);
}

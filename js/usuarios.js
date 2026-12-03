iniciar('usuarios.html', async () => {
  if (me.rol !== 'administrador') { $('#main').innerHTML = '<h1>Acceso restringido</h1><p class="sub">Los accesos los gestiona el administrador.</p>'; return; }
  const { data: us, error } = await db.rpc('listar_usuarios');
  if (error) return toast(error.message, true);
  const roles = '<option value="personal">Personal</option><option value="soporte">Soporte</option><option value="administrador">Administrador</option>';
  $('#main').innerHTML = `<div class="eb">Panel administrativo</div><h1>Usuarios y accesos</h1><p class="sub">Crea cuentas y define el rol y los permisos de cada una.</p>
    <div class="card"><div class="scroll"><table><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Permiso comercial</th><th>Estado</th><th></th></tr>` +
    us.map((u, i) => `<tr><td><b>${esc(u.nombre)}</b></td><td>${esc(u.email)}</td><td>${esc(ROL[u.rol])}</td><td>${u.permiso_comercial ? 'Sí' : 'No'}</td><td><span class="pill ${u.activo ? 'ok' : 'w'}">${u.activo ? 'Activo' : 'Inactivo'}</span></td><td><button class="btn o ed" data-i="${i}">Editar</button></td></tr>`).join('') +
    `</table></div></div>
    <div class="card"><h2>Crear cuenta nueva</h2><div class="row"><div><label for="c-e">Correo</label><input id="c-e" type="email"></div><div><label for="c-n">Nombre</label><input id="c-n"></div>
    <div><label for="c-c">Contraseña inicial (mínimo 6)</label><input id="c-c" type="password" autocomplete="new-password"></div></div>
    <div class="row"><div><label for="c-r">Rol</label><select id="c-r">${roles}</select></div><div style="flex:none;min-width:0"><label class="chk"><input type="checkbox" id="c-p">Permiso comercial</label></div></div>
    <p><button class="btn" id="c-go">${ic('plus')}Crear cuenta</button></p></div>
    <div class="card"><h2 id="ft">Editar perfil existente</h2><p class="mute">Elige una cuenta de la tabla con el botón Editar.</p>
    <div class="row"><div><label for="u-e">Correo</label><input id="u-e" readonly></div><div><label for="u-n">Nombre</label><input id="u-n"></div><div><label for="u-r">Rol</label><select id="u-r">${roles}</select></div></div>
    <label class="chk"><input type="checkbox" id="u-p">Permiso comercial</label><label class="chk"><input type="checkbox" id="u-a" checked>Cuenta activa</label>
    <p><button class="btn" id="u-go">${ic('check')}Guardar cambios</button></p></div>`;
  const listo = m => { toast(m); setTimeout(() => location.reload(), 900); };
  document.querySelectorAll('.ed').forEach(b => b.onclick = () => { const u = us[+b.dataset.i];
    $('#u-e').value = u.email; $('#u-n').value = u.nombre; $('#u-r').value = u.rol; $('#u-p').checked = u.permiso_comercial; $('#u-a').checked = u.activo;
    $('#ft').textContent = 'Editar perfil de ' + u.nombre; $('#u-n').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  $('#u-go').onclick = async () => {
    if (!$('#u-e').value) return toast('Elige primero una cuenta con el botón Editar.', true);
    const { error } = await db.rpc('guardar_perfil', { p_email: $('#u-e').value, p_nombre: $('#u-n').value, p_rol: $('#u-r').value, p_permiso: $('#u-p').checked, p_activo: $('#u-a').checked });
    if (error) return toast(error.message, true); listo('Perfil guardado.');
  };
  $('#c-go').onclick = async () => {
    const email = $('#c-e').value.trim(), pass = $('#c-c').value;
    if (!email || !$('#c-n').value.trim()) return toast('El correo y el nombre son obligatorios.', true);
    if (pass.length < 6) return toast('La contraseña debe tener al menos 6 caracteres.', true);
    // Cliente auxiliar sin sesión: crea la cuenta sin cerrar la sesión del administrador
    const aux = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { error: e1 } = await aux.auth.signUp({ email, password: pass });
    if (e1) return toast('No se pudo crear la cuenta: ' + e1.message, true);
    const { error: e2 } = await db.rpc('guardar_perfil', { p_email: email, p_nombre: $('#c-n').value, p_rol: $('#c-r').value, p_permiso: $('#c-p').checked, p_activo: true });
    if (e2) return toast(e2.message, true); listo('Cuenta creada con su perfil.');
  };
});

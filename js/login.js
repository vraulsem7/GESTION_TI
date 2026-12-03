(async () => {
  const { data } = await sb.auth.getSession();
  if (data.session) { location.href = 'resumen.html'; return; }
  $('#app').innerHTML = `<div class="login card"><div class="logo"><div class="mk">${ic('diamond')}</div><div><b>Quizaaro</b><small>Portal de soporte</small></div></div>
    <label for="em">Correo</label><input id="em" type="email" autocomplete="username">
    <label for="pw">Contraseña</label><input id="pw" type="password" autocomplete="current-password">
    <p><button class="btn" id="go">Iniciar sesión</button></p></div>`;
  const entrar = async () => {
    const { error } = await sb.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#pw').value });
    if (error) return toast('No se pudo iniciar sesión: ' + error.message, true);
    location.href = 'resumen.html';
  };
  $('#go').onclick = entrar;
  $('#pw').onkeydown = e => { if (e.key === 'Enter') entrar(); };
})();

-- OPCIONAL: 70 incidentes simulados repartidos en los últimos 3 meses, para que el panel tenga series de tiempo.
-- Son DATOS SIMULADOS de demostración (llevan el prefijo [Demo]); decláralos así en el documento.
-- Requiere el script 04. Ejecutar una sola vez. Para quitarlos: 06_quitar_datos_demo.sql
do $$
declare
  u_p uuid := (select id from auth.users where email = 'personal@quizaaro.test');
  u_p2 uuid := coalesce((select id from soporte.perfil where id = (select id from auth.users where email = 'personal2@quizaaro.test')),
                        (select id from auth.users where email = 'personal@quizaaro.test'));
  u_s uuid := (select id from auth.users where email = 'soporte@quizaaro.test');
  svc int[]; cats text[]; tipos text[]; prios text[] := array['Baja','Media','Alta','Crítica'];
  i int; v bigint; r numeric; est text; t0 timestamptz; t timestamptz; sol uuid; ped bigint; ev bigint; pr text;
begin
  perform setseed(0.42);
  select array_agg(id_servicio order by id_servicio) into svc from soporte.servicio;
  select array_agg(nombre order by nombre) into cats from soporte.categoria;
  select array_agg(nombre order by nombre) into tipos from soporte.tipo_solucion;
  for i in 1..70 loop
    r := random();
    est := case when r < .55 then 'Cerrado' when r < .70 then 'Resuelto' when r < .85 then 'En atención' when r < .93 then 'Registrado' else 'Sin asignar' end;
    t0 := now() - (1 + random() * 83) * interval '1 day' - random() * interval '9 hours';
    t := t0;
    sol := case when random() < .5 then u_p else u_p2 end;
    ped := case when random() < .4 then (select id_orden_origen from comercial.pedido offset floor(random() * 10000)::int limit 1) end;
    pr := prios[1 + floor(random() * 4)::int];
    insert into soporte.incidente (id_servicio, id_solicitante, descripcion, id_orden_origen, categoria, prioridad, id_responsable, estado, fecha_registro, fecha_actualizacion)
    values (svc[1 + floor(random() * array_length(svc, 1))::int], sol, '[Demo] Incidente simulado ' || i, ped,
            cats[1 + floor(random() * array_length(cats, 1))::int], case when est = 'Sin asignar' then null else pr end,
            case when est = 'Sin asignar' then null else u_s end, case when est = 'Sin asignar' then 'Registrado' else est end, t0, t0)
    returning id_incidente into v;
    insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle, fecha_evento)
    values (v, sol, 'Registro', 'Registrado', 'Incidente registrado', t0);
    if est <> 'Sin asignar' then
      t := least(t0 + random() * interval '2 hours', now());
      insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle, fecha_evento)
      values (v, u_s, 'Clasificación y asignación', 'Registrado', 'Prioridad: ' || pr, t);
    end if;
    if est in ('En atención','Resuelto','Cerrado') then
      t := least(t + random() * interval '3 hours', now());
      insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle, fecha_evento)
      values (v, u_s, 'Inicio de atención', 'En atención', 'Atención iniciada por el responsable', t);
      t := least(t + random() * interval '4 hours', now());
      insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle, fecha_evento)
      values (v, u_s, 'Avance', 'En atención', 'Diagnóstico: revisión del componente afectado', t);
    end if;
    if est in ('Resuelto','Cerrado') then
      t := least(t + random() * interval '30 hours', now());
      insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle, fecha_evento)
      values (v, u_s, 'Solución', 'Resuelto', 'Solución (' || tipos[1 + floor(random() * array_length(tipos, 1))::int] || '): ajuste aplicado. Comprobaciones: funcionamiento normal', t)
      returning id_evento into ev;
    end if;
    if est = 'Cerrado' then
      t := least(t + random() * interval '10 hours', now());
      insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle, id_evento_solucion, fecha_evento)
      values (v, sol, 'Verificación confirmada', 'Resuelto', 'Solución confirmada por el solicitante', ev, t);
      t := least(t + random() * interval '2 hours', now());
      insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle, fecha_evento)
      values (v, u_s, 'Cierre', 'Cerrado', 'Incidente cerrado por el responsable', t);
    end if;
    update soporte.incidente set fecha_actualizacion = t where id_incidente = v;
  end loop;
end $$;

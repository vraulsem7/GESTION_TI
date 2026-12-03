-- Versión final del prototipo. Ejecutar COMPLETO en el SQL Editor (si pide RLS, elegir "Run and enable RLS").

-- 1. Catálogos para que los campos se elijan de una lista
create table if not exists soporte.tipo_solucion (nombre text primary key);
create table if not exists soporte.destino_derivacion (nombre text primary key);
insert into soporte.tipo_solucion values ('Configuración corregida'),('Aplicación o código de terceros ajustado'),
 ('Restauración desde respaldo'),('Resuelto por el proveedor'),('Orientación al usuario'),('Otro') on conflict do nothing;
insert into soporte.destino_derivacion values ('Shopify'),('Desarrollador de la aplicación o tema'),
 ('Proveedor de pagos'),('Proveedor de hosting o dominio'),('Otro proveedor') on conflict do nothing;
alter table soporte.tipo_solucion enable row level security;
alter table soporte.destino_derivacion enable row level security;
drop policy if exists tipo_solucion_lectura on soporte.tipo_solucion;
drop policy if exists destino_lectura on soporte.destino_derivacion;
create policy tipo_solucion_lectura on soporte.tipo_solucion for select to authenticated using (soporte.rol_actual() is not null);
create policy destino_lectura on soporte.destino_derivacion for select to authenticated using (soporte.rol_actual() is not null);

-- 2. El incidente nace con categoría de la lista
drop function if exists soporte.registrar_incidente(integer, text, bigint);
create or replace function soporte.registrar_incidente(
  p_id_servicio integer, p_descripcion text, p_id_orden bigint default null, p_categoria text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_inc bigint;
begin
  if v_uid is null then raise exception 'Sesión no válida'; end if;
  if not exists (select 1 from soporte.perfil where id = v_uid and activo) then
    raise exception 'Usuario sin perfil activo'; end if;
  if p_descripcion is null or length(trim(p_descripcion)) = 0 then
    raise exception 'La descripción es obligatoria'; end if;
  if not exists (select 1 from soporte.servicio where id_servicio = p_id_servicio and disponible) then
    raise exception 'Servicio no disponible'; end if;
  if p_categoria is not null and not exists (select 1 from soporte.categoria where nombre = p_categoria) then
    raise exception 'Categoría no válida'; end if;
  if p_id_orden is not null then
    if not exists (select 1 from soporte.perfil where id = v_uid and permiso_comercial) then
      raise exception 'Sin permiso comercial para vincular pedidos'; end if;
    if not exists (select 1 from comercial.pedido where id_orden_origen = p_id_orden) then
      raise exception 'El pedido indicado no existe'; end if;
  end if;
  insert into soporte.incidente (id_servicio, id_solicitante, descripcion, id_orden_origen, categoria)
  values (p_id_servicio, v_uid, trim(p_descripcion), p_id_orden, p_categoria) returning id_incidente into v_inc;
  insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle)
  values (v_inc, v_uid, 'Registro', 'Registrado', 'Incidente registrado' || coalesce(' (categoría: ' || p_categoria || ')', ''));
  return v_inc;
end $$;

-- 3. La solución y la derivación usan listas
drop function if exists soporte.registrar_solucion(bigint, text, text);
create or replace function soporte.registrar_solucion(
  p_id_incidente bigint, p_solucion text, p_comprobaciones text, p_tipo text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_estado text; v_resp uuid;
begin
  if v_uid is null then raise exception 'Sesión no válida'; end if;
  if soporte.rol_actual() is distinct from 'soporte' then
    raise exception 'Solo el soporte responsable puede registrar la solución'; end if;
  if p_solucion is null or length(trim(p_solucion)) = 0 then raise exception 'La solución es obligatoria'; end if;
  if p_comprobaciones is null or length(trim(p_comprobaciones)) = 0 then
    raise exception 'El resultado de las comprobaciones es obligatorio'; end if;
  if p_tipo is not null and not exists (select 1 from soporte.tipo_solucion where nombre = p_tipo) then
    raise exception 'Tipo de solución no válido'; end if;
  select estado, id_responsable into v_estado, v_resp from soporte.incidente where id_incidente = p_id_incidente for update;
  if v_estado is null then raise exception 'El incidente no existe'; end if;
  if v_resp is distinct from v_uid then raise exception 'El incidente no está asignado a este usuario'; end if;
  if v_estado <> 'En atención' then raise exception 'El incidente debe estar En atención'; end if;
  update soporte.incidente set estado = 'Resuelto', fecha_actualizacion = now() where id_incidente = p_id_incidente;
  insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle)
  values (p_id_incidente, v_uid, 'Solución', 'Resuelto',
          'Solución' || coalesce(' (' || p_tipo || ')', '') || ': ' || trim(p_solucion) || '. Comprobaciones: ' || trim(p_comprobaciones));
end $$;

create or replace function soporte.registrar_avance(
  p_id_incidente bigint, p_tipo text, p_detalle text, p_destino text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_estado text; v_resp uuid;
begin
  if v_uid is null then raise exception 'Sesión no válida'; end if;
  if soporte.rol_actual() is distinct from 'soporte' then
    raise exception 'Solo el soporte responsable puede registrar avances'; end if;
  if p_tipo is null or p_tipo not in ('Diagnóstico','Acción realizada','Derivación externa') then
    raise exception 'Tipo de avance no válido'; end if;
  if coalesce(trim(p_detalle), '') = '' then raise exception 'El detalle es obligatorio'; end if;
  if p_tipo = 'Derivación externa' then
    if coalesce(trim(p_destino), '') = '' then raise exception 'Indique a quién se deriva el caso'; end if;
    if not exists (select 1 from soporte.destino_derivacion where nombre = p_destino) then
      raise exception 'Destino de derivación no válido'; end if;
  end if;
  select estado, id_responsable into v_estado, v_resp from soporte.incidente where id_incidente = p_id_incidente for update;
  if v_estado is null then raise exception 'El incidente no existe'; end if;
  if v_resp is distinct from v_uid then raise exception 'El incidente no está asignado a este usuario'; end if;
  if v_estado <> 'En atención' then raise exception 'El incidente debe estar En atención'; end if;
  insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle)
  values (p_id_incidente, v_uid, 'Avance', 'En atención',
          p_tipo || case when p_tipo = 'Derivación externa' then ' a ' || trim(p_destino) else '' end || ': ' || trim(p_detalle));
  update soporte.incidente set fecha_actualizacion = now() where id_incidente = p_id_incidente;
end $$;

-- 4. Reasignación de responsable (administrador)
create or replace function soporte.reasignar_incidente(p_id_incidente bigint, p_id_responsable uuid, p_motivo text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_estado text; v_actual uuid; v_nom text;
begin
  if soporte.rol_actual() is distinct from 'administrador' then
    raise exception 'Solo el administrador puede reasignar'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'El motivo de la reasignación es obligatorio'; end if;
  select nombre into v_nom from soporte.perfil where id = p_id_responsable and rol = 'soporte' and activo;
  if v_nom is null then raise exception 'El responsable debe ser un usuario de soporte activo'; end if;
  select estado, id_responsable into v_estado, v_actual from soporte.incidente where id_incidente = p_id_incidente for update;
  if v_estado is null then raise exception 'El incidente no existe'; end if;
  if v_estado = 'Cerrado' then raise exception 'No se puede reasignar un incidente cerrado'; end if;
  if v_actual is null then raise exception 'El incidente aún no tiene responsable; use clasificar y asignar'; end if;
  if v_actual = p_id_responsable then raise exception 'El incidente ya está asignado a ese responsable'; end if;
  update soporte.incidente set id_responsable = p_id_responsable, fecha_actualizacion = now() where id_incidente = p_id_incidente;
  insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle)
  values (p_id_incidente, v_uid, 'Clasificación y asignación', v_estado, 'Reasignación a ' || v_nom || ': ' || trim(p_motivo));
end $$;

-- 5. Datos del panel de incidentes
create or replace function soporte.panel_incidentes(
  p_desde date default null, p_hasta date default null, p_servicio integer default null,
  p_categoria text default null, p_prioridad text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if soporte.rol_actual() is distinct from 'administrador' then
    raise exception 'Solo el administrador consulta indicadores'; end if;
  return (
    with f as (
      select i.id_incidente, i.estado, i.prioridad, i.categoria, i.fecha_registro, i.id_orden_origen, i.id_responsable,
             s.nombre as servicio, r.nombre as responsable,
             (select min(e.fecha_evento) from soporte.evento_incidente e where e.id_incidente = i.id_incidente and e.accion = 'Inicio de atención') as f_atencion,
             (select min(e.fecha_evento) from soporte.evento_incidente e where e.id_incidente = i.id_incidente and e.accion = 'Solución') as f_solucion,
             (select min(e.fecha_evento) from soporte.evento_incidente e where e.id_incidente = i.id_incidente and e.accion = 'Cierre') as f_cierre
      from soporte.incidente i join soporte.servicio s on s.id_servicio = i.id_servicio
      left join soporte.perfil r on r.id = i.id_responsable
      where (p_desde is null or i.fecha_registro::date >= p_desde) and (p_hasta is null or i.fecha_registro::date <= p_hasta)
        and (p_servicio is null or i.id_servicio = p_servicio) and (p_categoria is null or i.categoria = p_categoria)
        and (p_prioridad is null or i.prioridad = p_prioridad))
    select jsonb_build_object(
      'generado_en', now(),
      'total', (select count(*) from f),
      'abiertos', (select count(*) from f where estado <> 'Cerrado'),
      'sin_asignar', (select count(*) from f where id_responsable is null),
      'cerrados', (select count(*) from f where estado = 'Cerrado'),
      'con_pedido', (select count(*) from f where id_orden_origen is not null),
      'seg_atencion', (select avg(extract(epoch from f_atencion - fecha_registro)) from f),
      'seg_solucion', (select avg(extract(epoch from f_solucion - fecha_registro)) from f),
      'semanas', coalesce((select jsonb_agg(x order by x.semana) from (
          select to_char(w, 'YYYY-MM-DD') as semana,
                 (select count(*) from f where date_trunc('week', fecha_registro) = w) as registrados,
                 (select count(*) from f where f_cierre is not null and date_trunc('week', f_cierre) = w) as cerrados
          from generate_series((select date_trunc('week', min(fecha_registro)) from f), date_trunc('week', now()), interval '1 week') w) x), '[]'::jsonb),
      'por_estado', coalesce((select jsonb_object_agg(k, n) from (select estado k, count(*) n from f group by 1) x), '{}'::jsonb),
      'por_servicio', coalesce((select jsonb_object_agg(k, n) from (select servicio k, count(*) n from f group by 1) x), '{}'::jsonb),
      'por_categoria', coalesce((select jsonb_object_agg(k, n) from (select coalesce(categoria, 'Sin clasificar') k, count(*) n from f group by 1) x), '{}'::jsonb),
      'por_prioridad', coalesce((select jsonb_object_agg(k, n) from (select coalesce(prioridad, 'Sin asignar') k, count(*) n from f group by 1) x), '{}'::jsonb),
      'por_responsable', coalesce((select jsonb_object_agg(k, n) from (select coalesce(responsable, 'Sin asignar') k, count(*) n from f where estado <> 'Cerrado' group by 1) x), '{}'::jsonb),
      'antiguos', coalesce((select jsonb_agg(a order by a.fecha_registro) from (
          select id_incidente, servicio, estado, coalesce(prioridad, 'Sin asignar') as prioridad, fecha_registro
          from f where estado <> 'Cerrado' order by fecha_registro limit 6) a), '[]'::jsonb)));
end $$;

-- 6. Permisos
grant select on all tables in schema soporte to authenticated;
revoke execute on all functions in schema soporte from public, anon;
grant execute on all functions in schema soporte to authenticated;

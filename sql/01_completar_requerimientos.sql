-- Ejecutar completo en el SQL Editor de Supabase (si pide RLS, elegir "Run and enable RLS")

-- A. Privilegios: solo lectura sobre lo comercial; las escrituras pasan por funciones
revoke all on all tables in schema comercial from anon, authenticated;
revoke all on all tables in schema soporte from anon, authenticated;

-- B. RF01: soporte ve los casos asignados a él o sin asignar; administración ve todos; personal, los suyos
drop policy if exists incidente_lectura on soporte.incidente;
create policy incidente_lectura on soporte.incidente for select to authenticated
using (id_solicitante = auth.uid()
  or soporte.rol_actual() = 'administrador'
  or (soporte.rol_actual() = 'soporte' and (id_responsable = auth.uid() or id_responsable is null)));

create or replace function soporte.listar_usuarios()
returns table (id uuid, email text, nombre text, rol text, permiso_comercial boolean, activo boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if soporte.rol_actual() is distinct from 'administrador' then
    raise exception 'Solo el administrador gestiona accesos'; end if;
  return query select p.id, u.email::text, p.nombre, p.rol, p.permiso_comercial, p.activo
               from soporte.perfil p join auth.users u on u.id = p.id order by p.rol, p.nombre;
end $$;

create or replace function soporte.guardar_perfil(
  p_email text, p_nombre text, p_rol text, p_permiso boolean, p_activo boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if soporte.rol_actual() is distinct from 'administrador' then
    raise exception 'Solo el administrador gestiona accesos'; end if;
  if p_rol is null or p_rol not in ('personal','soporte','administrador') then
    raise exception 'Rol no válido'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'El nombre es obligatorio'; end if;
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then
    raise exception 'No existe una cuenta con ese correo; créala primero en Supabase Authentication'; end if;
  if v_id = auth.uid() and (p_rol <> 'administrador' or not coalesce(p_activo, true)) then
    raise exception 'No puede quitarse su propio acceso de administrador'; end if;
  insert into soporte.perfil (id, nombre, rol, permiso_comercial, activo)
  values (v_id, trim(p_nombre), p_rol, coalesce(p_permiso, false), coalesce(p_activo, true))
  on conflict (id) do update set nombre = excluded.nombre, rol = excluded.rol,
    permiso_comercial = excluded.permiso_comercial, activo = excluded.activo;
  return v_id;
end $$;

-- C. RF04: categorías válidas y detalle completo de la modificación
create table if not exists soporte.categoria (nombre text primary key, descripcion text);
insert into soporte.categoria values
 ('Rendimiento de la tienda','Lentitud o caídas del sitio'),
 ('Pagos','Fallas de cobro o confirmación de pagos'),
 ('Catálogo y productos','Carga o actualización de productos'),
 ('Pedidos','Registro o seguimiento de pedidos'),
 ('Respaldo y recuperación','Copias de seguridad y restauración'),
 ('Acceso y cuentas','Ingreso o permisos de usuarios'),
 ('Otro','Casos no previstos')
on conflict do nothing;
alter table soporte.categoria enable row level security;
drop policy if exists categoria_lectura on soporte.categoria;
create policy categoria_lectura on soporte.categoria for select to authenticated
  using (soporte.rol_actual() is not null);

create or replace function soporte.clasificar_asignar_incidente(
  p_id_incidente bigint, p_categoria text, p_prioridad text, p_id_responsable uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_estado text; v_nom text;
begin
  if v_uid is null then raise exception 'Sesión no válida'; end if;
  if soporte.rol_actual() is distinct from 'soporte' and soporte.rol_actual() is distinct from 'administrador' then
    raise exception 'Sin permiso para clasificar y asignar'; end if;
  if not exists (select 1 from soporte.categoria where nombre = p_categoria) then
    raise exception 'Categoría no válida'; end if;
  if p_prioridad is null or p_prioridad not in ('Baja','Media','Alta','Crítica') then
    raise exception 'Prioridad no válida'; end if;
  select nombre into v_nom from soporte.perfil
   where id = p_id_responsable and rol = 'soporte' and activo;
  if v_nom is null then raise exception 'El responsable debe ser un usuario de soporte activo'; end if;
  select estado into v_estado from soporte.incidente where id_incidente = p_id_incidente for update;
  if v_estado is null then raise exception 'El incidente no existe'; end if;
  if v_estado <> 'Registrado' then
    raise exception 'Solo se puede clasificar un incidente en estado Registrado'; end if;
  update soporte.incidente set categoria = p_categoria, prioridad = p_prioridad,
    id_responsable = p_id_responsable, fecha_actualizacion = now() where id_incidente = p_id_incidente;
  insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle)
  values (p_id_incidente, v_uid, 'Clasificación y asignación', 'Registrado',
          'Categoría: ' || p_categoria || '; prioridad: ' || p_prioridad || '; responsable: ' || v_nom);
end $$;

-- D. RF05: diagnóstico, acciones y derivaciones externas durante la atención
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
  if p_tipo = 'Derivación externa' and coalesce(trim(p_destino), '') = '' then
    raise exception 'Indique a quién se deriva el caso'; end if;
  select estado, id_responsable into v_estado, v_resp
    from soporte.incidente where id_incidente = p_id_incidente for update;
  if v_estado is null then raise exception 'El incidente no existe'; end if;
  if v_resp is distinct from v_uid then raise exception 'El incidente no está asignado a este usuario'; end if;
  if v_estado <> 'En atención' then raise exception 'El incidente debe estar En atención'; end if;
  insert into soporte.evento_incidente (id_incidente, id_autor, accion, estado_resultante, detalle)
  values (p_id_incidente, v_uid, 'Avance', 'En atención',
          p_tipo || case when p_tipo = 'Derivación externa' then ' a ' || trim(p_destino) else '' end
                 || ': ' || trim(p_detalle));
  update soporte.incidente set fecha_actualizacion = now() where id_incidente = p_id_incidente;
end $$;

-- E. RF08: componentes, respaldos y pruebas de recuperación (la prueba hereda el componente de su respaldo)
create table if not exists soporte.componente (
  id_componente integer generated always as identity primary key,
  nombre text not null unique, descripcion text);
insert into soporte.componente (nombre, descripcion) values
 ('DataMart DW_Quizaaro (SQL Server)','Origen analítico del histórico comercial'),
 ('Base de soporte (Supabase)','Esquemas soporte y comercial en PostgreSQL'),
 ('Código del portal','Archivos HTML, CSS y JavaScript del portal')
on conflict (nombre) do nothing;

create table if not exists soporte.respaldo (
  id_respaldo bigint generated always as identity primary key,
  id_componente integer not null references soporte.componente(id_componente),
  herramienta text not null,
  fecha_respaldo timestamptz not null,
  archivo text not null,
  tamano_bytes bigint check (tamano_bytes is null or tamano_bytes > 0),
  verificacion text not null,
  registrado_por uuid not null references soporte.perfil(id),
  registrado_en timestamptz not null default now(),
  unique (id_respaldo, id_componente));

create table if not exists soporte.prueba_recuperacion (
  id_prueba bigint generated always as identity primary key,
  id_respaldo bigint not null,
  id_componente integer not null,
  entorno text not null,
  responsable text not null,
  fecha_inicio timestamptz not null,
  fecha_fin timestamptz not null,
  resultado text not null check (resultado in ('Satisfactoria','Parcial','Fallida')),
  observaciones text not null,
  evidencia text not null,
  registrado_por uuid not null references soporte.perfil(id),
  registrado_en timestamptz not null default now(),
  check (fecha_fin >= fecha_inicio),
  foreign key (id_respaldo, id_componente) references soporte.respaldo(id_respaldo, id_componente));

alter table soporte.componente enable row level security;
alter table soporte.respaldo enable row level security;
alter table soporte.prueba_recuperacion enable row level security;
drop policy if exists componente_admin on soporte.componente;
drop policy if exists respaldo_admin on soporte.respaldo;
drop policy if exists prueba_admin on soporte.prueba_recuperacion;
create policy componente_admin on soporte.componente for select to authenticated using (soporte.rol_actual() = 'administrador');
create policy respaldo_admin on soporte.respaldo for select to authenticated using (soporte.rol_actual() = 'administrador');
create policy prueba_admin on soporte.prueba_recuperacion for select to authenticated using (soporte.rol_actual() = 'administrador');

create or replace function soporte.registrar_respaldo(
  p_componente integer, p_herramienta text, p_fecha timestamptz, p_archivo text,
  p_tamano bigint, p_verificacion text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if soporte.rol_actual() is distinct from 'administrador' then
    raise exception 'Solo el administrador registra respaldos'; end if;
  if not exists (select 1 from soporte.componente where id_componente = p_componente) then
    raise exception 'Componente no válido'; end if;
  if coalesce(trim(p_herramienta), '') = '' or coalesce(trim(p_archivo), '') = ''
     or coalesce(trim(p_verificacion), '') = '' or p_fecha is null then
    raise exception 'Complete herramienta, fecha, archivo y verificación'; end if;
  if p_fecha > now() then raise exception 'La fecha del respaldo no puede ser futura'; end if;
  insert into soporte.respaldo (id_componente, herramienta, fecha_respaldo, archivo, tamano_bytes, verificacion, registrado_por)
  values (p_componente, trim(p_herramienta), p_fecha, trim(p_archivo), p_tamano, trim(p_verificacion), auth.uid())
  returning id_respaldo into v_id;
  return v_id;
end $$;

create or replace function soporte.registrar_prueba_recuperacion(
  p_respaldo bigint, p_entorno text, p_responsable text, p_inicio timestamptz, p_fin timestamptz,
  p_resultado text, p_observaciones text, p_evidencia text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_comp integer; v_fecha timestamptz; v_id bigint;
begin
  if soporte.rol_actual() is distinct from 'administrador' then
    raise exception 'Solo el administrador registra pruebas de recuperación'; end if;
  select id_componente, fecha_respaldo into v_comp, v_fecha from soporte.respaldo where id_respaldo = p_respaldo;
  if v_comp is null then raise exception 'El respaldo indicado no está registrado'; end if;
  if coalesce(trim(p_entorno), '') = '' or coalesce(trim(p_responsable), '') = ''
     or coalesce(trim(p_observaciones), '') = '' or coalesce(trim(p_evidencia), '') = ''
     or p_inicio is null or p_fin is null then
    raise exception 'Complete entorno, responsable, fechas, observaciones y evidencia'; end if;
  if p_resultado is null or p_resultado not in ('Satisfactoria','Parcial','Fallida') then
    raise exception 'Resultado no válido'; end if;
  if p_fin < p_inicio then raise exception 'La fecha de fin no puede ser anterior al inicio'; end if;
  if p_inicio < v_fecha then raise exception 'La prueba no puede iniciar antes de la fecha del respaldo'; end if;
  insert into soporte.prueba_recuperacion (id_respaldo, id_componente, entorno, responsable, fecha_inicio,
    fecha_fin, resultado, observaciones, evidencia, registrado_por)
  values (p_respaldo, v_comp, trim(p_entorno), trim(p_responsable), p_inicio, p_fin, p_resultado,
          trim(p_observaciones), trim(p_evidencia), auth.uid())
  returning id_prueba into v_id;
  return v_id;
end $$;

-- F. RF09: indicadores con periodo, filtros y hora de generación
create or replace function soporte.indicadores_soporte(
  p_desde date default null, p_hasta date default null, p_servicio integer default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if soporte.rol_actual() is distinct from 'administrador' then
    raise exception 'Solo el administrador consulta indicadores'; end if;
  return (
    with f as (
      select i.id_incidente, i.estado, i.prioridad, i.categoria, i.fecha_registro, s.nombre as servicio
      from soporte.incidente i join soporte.servicio s on s.id_servicio = i.id_servicio
      where (p_desde is null or i.fecha_registro::date >= p_desde)
        and (p_hasta is null or i.fecha_registro::date <= p_hasta)
        and (p_servicio is null or i.id_servicio = p_servicio))
    select jsonb_build_object(
      'periodo', jsonb_build_object('desde', p_desde, 'hasta', p_hasta, 'servicio', p_servicio),
      'generado_en', now(),
      'total', (select count(*) from f),
      'por_estado', coalesce((select jsonb_object_agg(k, n) from (select estado k, count(*) n from f group by 1) x), '{}'::jsonb),
      'por_servicio', coalesce((select jsonb_object_agg(k, n) from (select servicio k, count(*) n from f group by 1) x), '{}'::jsonb),
      'por_prioridad', coalesce((select jsonb_object_agg(k, n) from (select coalesce(prioridad,'Sin asignar') k, count(*) n from f group by 1) x), '{}'::jsonb),
      'por_categoria', coalesce((select jsonb_object_agg(k, n) from (select coalesce(categoria,'Sin clasificar') k, count(*) n from f group by 1) x), '{}'::jsonb),
      'segundos_hasta_atencion', (select avg(extract(epoch from (e.fecha_evento - f.fecha_registro)))
          from f join soporte.evento_incidente e on e.id_incidente = f.id_incidente and e.accion = 'Inicio de atención'),
      'segundos_hasta_solucion', (select avg(extract(epoch from (s.fe - f.fecha_registro)))
          from f join (select id_incidente, min(fecha_evento) fe from soporte.evento_incidente
                       where accion = 'Solución' group by 1) s on s.id_incidente = f.id_incidente)));
end $$;

create or replace function soporte.indicadores_comerciales(p_desde date default null, p_hasta date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if soporte.rol_actual() is distinct from 'administrador' then
    raise exception 'Solo el administrador consulta indicadores'; end if;
  if not exists (select 1 from soporte.perfil where id = auth.uid() and activo and permiso_comercial) then
    raise exception 'Sin permiso comercial para consultar pedidos'; end if;
  return (
    with l as (
      select p.id_orden_origen, p.estado_financiero, to_char(p.fecha_pedido, 'YYYY-MM') as periodo,
             d.cantidad, d.total_orden_asignado, d.reembolso_asignado
      from comercial.pedido p join comercial.detalle_pedido d on d.id_orden_origen = p.id_orden_origen
      where (p_desde is null or p.fecha_pedido >= p_desde) and (p_hasta is null or p.fecha_pedido <= p_hasta))
    select jsonb_build_object(
      'periodo', jsonb_build_object('desde', p_desde, 'hasta', p_hasta),
      'generado_en', now(),
      'corte', (select to_jsonb(c) from comercial.corte_info c where c.id = 1),
      'control', (select jsonb_build_object('pedidos', count(distinct id_orden_origen), 'lineas', count(*),
                    'unidades', coalesce(sum(cantidad), 0), 'importe', coalesce(sum(total_orden_asignado), 0)) from l),
      'ventas', coalesce((select jsonb_agg(x order by x.periodo, x.estado_financiero) from (
          select periodo, estado_financiero, count(distinct id_orden_origen) as pedidos,
                 sum(cantidad) as unidades, sum(total_orden_asignado) as importe,
                 coalesce(sum(reembolso_asignado), 0) as reembolsos
          from l where estado_financiero in ('PAGADO','REEMBOLSO_PARCIAL') group by 1, 2) x), '[]'::jsonb),
      'por_estado', coalesce((select jsonb_agg(x order by x.estado_financiero) from (
          select estado_financiero, count(distinct id_orden_origen) as pedidos from l group by 1) x), '[]'::jsonb)));
end $$;

-- G. Permisos finales
grant select on all tables in schema comercial to authenticated;
grant select on all tables in schema soporte to authenticated;
grant insert, update on soporte.servicio to authenticated;
revoke execute on all functions in schema soporte from public, anon;
grant execute on all functions in schema soporte to authenticated;

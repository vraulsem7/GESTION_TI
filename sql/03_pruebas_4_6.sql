-- Pruebas de 4.6 (RF01 a RF09). Ejecutar COMPLETO en el SQL Editor de Supabase.
-- Requisitos: scripts 01 y 02 aplicados, cuenta personal2@quizaaro.test con perfil y al menos un respaldo registrado en Continuidad.
-- Las operaciones válidas se revierten y los cambios temporales se restauran. Solo quedan huecos en los números de evento.
drop table if exists resultados_prueba;
create temp table resultados_prueba (caso text, requisito text, descripcion text, esperado text, obtenido text, resultado text);
drop table if exists _orig_perfil; drop table if exists _orig_serv;
create temp table _orig_perfil as select id, permiso_comercial from soporte.perfil;
create temp table _orig_serv as select id_servicio, disponible from soporte.servicio;

-- modo: 'x' espera rechazo o texto; 'ok' espera aceptación y la revierte; 'v' compara un valor
create or replace function pg_temp.probar(p_caso text, p_req text, p_desc text, p_email text, p_sql text, p_esperado text, p_modo text default 'x')
returns void language plpgsql as $f$
declare v_msg text; v_uid uuid;
begin
  if p_email is null then perform set_config('request.jwt.claims', '', true);
  else select id into v_uid from auth.users where email = p_email;
       perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  end if;
  begin
    if p_email is not null then execute 'set local role authenticated'; end if;
    if p_modo = 'v' then execute p_sql into v_msg;
    else execute p_sql; v_msg := 'Operación aceptada';
         if p_modo = 'ok' then raise exception '__revertir__'; end if;
    end if;
  exception when others then
    if sqlerrm = '__revertir__' then v_msg := 'Operación aceptada'; else v_msg := sqlerrm; end if;
  end;
  execute 'reset role';
  insert into resultados_prueba values (p_caso, p_req, p_desc, p_esperado, v_msg, case when v_msg like p_esperado then 'Correcto' else 'Revisar' end);
end $f$;

-- RF01 Acceso y permisos
select pg_temp.probar('P01','RF01','Personal solo ve sus propios incidentes','personal@quizaaro.test',
 $q$select count(*)::text from soporte.incidente$q$,
 (select count(*)::text from soporte.incidente where id_solicitante = (select id from auth.users where email='personal@quizaaro.test')),'v');
select pg_temp.probar('P02','RF01/RF06','Otra cuenta de personal no ve los incidentes de personal','personal2@quizaaro.test',
 $q$select count(*)::text from soporte.incidente where id_solicitante = (select id from auth.users where email='personal@quizaaro.test')$q$,'0','v');
select pg_temp.probar('P03','RF01','Personal no puede clasificar ni asignar','personal@quizaaro.test',
 $q$select soporte.clasificar_asignar_incidente(1,'Pagos','Alta',(select id from auth.users where email='soporte@quizaaro.test'))$q$,'Sin permiso para clasificar y asignar');
select pg_temp.probar('P04','RF01','Soporte no gestiona accesos','soporte@quizaaro.test',
 $q$select soporte.guardar_perfil('soporte@quizaaro.test','X','administrador',true,true)$q$,'Solo el administrador gestiona accesos');
select pg_temp.probar('P05','RF01','El administrador no puede quitarse su propio acceso','admin@quizaaro.test',
 $q$select soporte.guardar_perfil('admin@quizaaro.test','Administrador Quizaaro','personal',true,true)$q$,'No puede quitarse su propio acceso de administrador');
select pg_temp.probar('P06','RF01','Sin sesión no se registra un incidente',null,
 $q$select soporte.registrar_incidente(1,'Prueba',null)$q$,'Sesión no válida');
select pg_temp.probar('P07','RF01','Personal no consulta indicadores','personal@quizaaro.test',
 $q$select soporte.indicadores_soporte()$q$,'Solo el administrador consulta indicadores');
update soporte.perfil set permiso_comercial = false where id = (select id from auth.users where email='personal@quizaaro.test');
select pg_temp.probar('P08','RF01/RF07','Sin permiso comercial se rechaza la búsqueda de pedidos','personal@quizaaro.test',
 $q$select soporte.buscar_pedidos('QUIZ2884')$q$,'Sin permiso comercial para consultar pedidos');
update soporte.perfil p set permiso_comercial = o.permiso_comercial from _orig_perfil o where o.id = p.id;

-- RF02 Catálogo de servicios
select pg_temp.probar('P09','RF02','Personal no puede modificar el catálogo','personal@quizaaro.test',
 $q$insert into soporte.servicio (nombre) values ('Servicio no autorizado')$q$,'%row-level security%');
select pg_temp.probar('P10','RF02','El catálogo no admite eliminar servicios','admin@quizaaro.test',
 $q$delete from soporte.servicio where id_servicio = (select min(id_servicio) from soporte.servicio)$q$,'permission denied for table servicio');
update soporte.servicio set disponible = false where id_servicio = (select min(id_servicio) from soporte.servicio);
select pg_temp.probar('P11','RF02','Un servicio no disponible no admite nuevos incidentes','personal@quizaaro.test',
 $q$select soporte.registrar_incidente((select min(id_servicio) from soporte.servicio),'Prueba',null)$q$,'Servicio no disponible');
update soporte.servicio s set disponible = o.disponible from _orig_serv o where o.id_servicio = s.id_servicio;
select pg_temp.probar('P12','RF02','Todos los incidentes conservan su servicio','admin@quizaaro.test',
 $q$select (count(*) = (select count(*) from soporte.incidente))::text from soporte.incidente i join soporte.servicio s on s.id_servicio = i.id_servicio$q$,'true','v');

-- RF03 Registro de incidentes
select pg_temp.probar('P13','RF03','Se rechaza una descripción vacía','personal@quizaaro.test',
 $q$select soporte.registrar_incidente((select min(id_servicio) from soporte.servicio),'   ',null)$q$,'La descripción es obligatoria');
select pg_temp.probar('P14','RF03','Se rechaza un servicio inexistente','personal@quizaaro.test',
 $q$select soporte.registrar_incidente(999999,'Prueba',null)$q$,'Servicio no disponible');
select pg_temp.probar('P15','RF03','Se rechaza un pedido inexistente','personal@quizaaro.test',
 $q$select soporte.registrar_incidente((select min(id_servicio) from soporte.servicio),'Prueba',999999999)$q$,'El pedido indicado no existe');

-- RF04 Clasificación y asignación
select pg_temp.probar('P16','RF04','Se rechaza una categoría fuera del catálogo','admin@quizaaro.test',
 $q$select soporte.clasificar_asignar_incidente(1,'Categoría falsa','Alta',(select id from auth.users where email='soporte@quizaaro.test'))$q$,'Categoría no válida');
select pg_temp.probar('P17','RF04','Se rechaza una prioridad inválida','admin@quizaaro.test',
 $q$select soporte.clasificar_asignar_incidente(1,'Pagos','Urgente',(select id from auth.users where email='soporte@quizaaro.test'))$q$,'Prioridad no válida');
select pg_temp.probar('P18','RF04','El responsable debe ser de soporte','admin@quizaaro.test',
 $q$select soporte.clasificar_asignar_incidente(1,'Pagos','Alta',(select id from auth.users where email='admin@quizaaro.test'))$q$,'El responsable debe ser un usuario de soporte activo');
select pg_temp.probar('P19','RF04','Solo se clasifica un incidente Registrado','admin@quizaaro.test',
 $q$select soporte.clasificar_asignar_incidente((select id_incidente from soporte.incidente where estado='Cerrado' limit 1),'Pagos','Alta',(select id from auth.users where email='soporte@quizaaro.test'))$q$,'Solo se puede clasificar un incidente en estado Registrado');
select pg_temp.probar('P20','RF04','Una clasificación válida es aceptada','admin@quizaaro.test',
 $q$select soporte.clasificar_asignar_incidente((select id_incidente from soporte.incidente where estado='Registrado' and id_responsable is null limit 1),'Pagos','Alta',(select id from auth.users where email='soporte@quizaaro.test'))$q$,'Operación aceptada','ok');

-- RF05 Atención y cierre
select pg_temp.probar('P21','RF05','Se rechaza un tipo de avance inválido','soporte@quizaaro.test',
 $q$select soporte.registrar_avance(1,'Otro','Detalle',null)$q$,'Tipo de avance no válido');
select pg_temp.probar('P22','RF05','Una derivación externa exige destino','soporte@quizaaro.test',
 $q$select soporte.registrar_avance(1,'Derivación externa','Detalle',null)$q$,'Indique a quién se deriva el caso');
select pg_temp.probar('P23','RF05','No se registran avances en un incidente no asignado','soporte@quizaaro.test',
 $q$select soporte.registrar_avance((select id_incidente from soporte.incidente where estado='Registrado' and id_responsable is null limit 1),'Diagnóstico','Detalle',null)$q$,'El incidente no está asignado a este usuario');
select pg_temp.probar('P24','RF05','No se registran avances fuera de En atención','soporte@quizaaro.test',
 $q$select soporte.registrar_avance((select id_incidente from soporte.incidente where estado='Cerrado' and id_responsable=(select id from auth.users where email='soporte@quizaaro.test') limit 1),'Diagnóstico','Detalle',null)$q$,'El incidente debe estar En atención');
select pg_temp.probar('P25','RF05','La solución exige comprobaciones','soporte@quizaaro.test',
 $q$select soporte.registrar_solucion(1,'Solución',' ')$q$,'El resultado de las comprobaciones es obligatorio');
select pg_temp.probar('P26','RF05','Solo el solicitante verifica la solución','soporte@quizaaro.test',
 $q$select soporte.verificar_solucion((select id_incidente from soporte.incidente where estado='Resuelto' limit 1),true,null)$q$,'Solo el solicitante puede verificar la solución');
select pg_temp.probar('P27','RF05','Al rechazar la solución se exige observación','personal@quizaaro.test',
 $q$select soporte.verificar_solucion(1,false,null)$q$,'Al rechazar la solución debe indicar qué problema continúa');
select pg_temp.probar('P28','RF05','No se cierra sin confirmación del solicitante','soporte@quizaaro.test',
 $q$select soporte.cerrar_incidente((select id_incidente from soporte.incidente i where estado='Resuelto' and not exists (select 1 from soporte.evento_incidente e where e.id_incidente=i.id_incidente and e.accion='Verificación confirmada') limit 1))$q$,'Falta la confirmación del solicitante sobre la solución vigente');
select pg_temp.probar('P29','RF05','Un inicio de atención válido es aceptado','soporte@quizaaro.test',
 $q$select soporte.iniciar_atencion((select id_incidente from soporte.incidente where estado='Registrado' and id_responsable=(select id from auth.users where email='soporte@quizaaro.test') limit 1))$q$,'Operación aceptada','ok');
select pg_temp.probar('P30','RF05','El historial no admite modificaciones',null,
 $q$update soporte.evento_incidente set detalle='alterado' where id_evento=(select min(id_evento) from soporte.evento_incidente)$q$,'El historial no admite modificaciones ni eliminaciones');

-- RF06 Consulta de seguimiento
select pg_temp.probar('P31','RF06','El solicitante ve todos los eventos de su incidente','personal@quizaaro.test',
 $q$select count(*)::text from soporte.evento_incidente where id_incidente = 1$q$,
 (select count(*)::text from soporte.evento_incidente where id_incidente = 1),'v');

-- RF07 Consulta comercial
select pg_temp.probar('P32','RF07','La búsqueda exige al menos un criterio','personal@quizaaro.test',
 $q$select soporte.buscar_pedidos()$q$,'Indique al menos un criterio de búsqueda');
select pg_temp.probar('P33','RF07','Se rechaza un rango de fechas invertido','personal@quizaaro.test',
 $q$select soporte.buscar_pedidos(null,'2025-12-31','2025-01-01',null,null)$q$,'La fecha inicial no puede ser posterior a la final');
select pg_temp.probar('P34','RF07','La consulta no puede modificar pedidos','personal@quizaaro.test',
 $q$update comercial.pedido set moneda='USD' where id_orden_origen=1$q$,'permission denied for table pedido');
select pg_temp.probar('P35','RF07','La consulta no puede eliminar líneas de pedido','personal@quizaaro.test',
 $q$delete from comercial.detalle_pedido where id_orden_origen=1$q$,'permission denied for table detalle_pedido');
select pg_temp.probar('P36','RF07','Se informa la procedencia del corte','personal@quizaaro.test',
 $q$select soporte.info_corte() ->> 'origen'$q$,'DW_Quizaaro%','v');
select pg_temp.probar('P37','RF07','QUIZ2884: total y líneas coinciden con la fuente','personal@quizaaro.test',
 $q$select (soporte.buscar_pedidos('QUIZ2884') -> 'resultados' -> 0 ->> 'total') || ' / ' || (soporte.buscar_pedidos('QUIZ2884') -> 'resultados' -> 0 ->> 'lineas')$q$,'271.22 / 2','v');
select pg_temp.probar('P38','RF07','Pedidos PAGADO de junio de 2025 coinciden con la fuente','personal@quizaaro.test',
 $q$select soporte.buscar_pedidos(null,'2025-06-01','2025-06-30','PAGADO',null) ->> 'total'$q$,'566','v');
select pg_temp.probar('P39','RF07','Pedidos con producto Collar coinciden con la fuente','personal@quizaaro.test',
 $q$select soporte.buscar_pedidos(null,null,null,null,'Collar') ->> 'total'$q$,'5301','v');

-- RF08 Evidencias de continuidad
select pg_temp.probar('P40','RF08','Personal no ve los respaldos','personal@quizaaro.test',
 $q$select count(*)::text from soporte.respaldo$q$,'0','v');
select pg_temp.probar('P41','RF08','Se rechaza una prueba sin evidencia','admin@quizaaro.test',
 $q$select soporte.registrar_prueba_recuperacion((select min(id_respaldo) from soporte.respaldo),'Entorno','Responsable',now()-interval '1 minute',now(),'Satisfactoria','Observación','')$q$,'Complete entorno, responsable, fechas, observaciones y evidencia');
select pg_temp.probar('P42','RF08','Se rechaza una prueba con fin anterior al inicio','admin@quizaaro.test',
 $q$select soporte.registrar_prueba_recuperacion((select min(id_respaldo) from soporte.respaldo),'Entorno','Responsable',now(),now()-interval '1 hour','Satisfactoria','Observación','Evidencia')$q$,'La fecha de fin no puede ser anterior al inicio');
select pg_temp.probar('P43','RF08','Se rechaza una prueba que inicia antes del respaldo','admin@quizaaro.test',
 $q$select soporte.registrar_prueba_recuperacion((select min(id_respaldo) from soporte.respaldo),'Entorno','Responsable',(select fecha_respaldo - interval '1 day' from soporte.respaldo order by id_respaldo limit 1),now(),'Satisfactoria','Observación','Evidencia')$q$,'La prueba no puede iniciar antes de la fecha del respaldo');
select pg_temp.probar('P44','RF08','El componente de la prueba debe ser el del respaldo',null,
 $q$insert into soporte.prueba_recuperacion (id_respaldo,id_componente,entorno,responsable,fecha_inicio,fecha_fin,resultado,observaciones,evidencia,registrado_por) select r.id_respaldo,(select c.id_componente from soporte.componente c where c.id_componente <> r.id_componente limit 1),'e','r',now(),now(),'Fallida','o','e',(select id from auth.users where email='admin@quizaaro.test') from soporte.respaldo r order by r.id_respaldo limit 1$q$,'%violates foreign key constraint%');
select pg_temp.probar('P45','RF08','Se rechaza un respaldo con fecha futura','admin@quizaaro.test',
 $q$select soporte.registrar_respaldo(1,'pg_dump',now()+interval '1 day','x.sql',null,'Verificación')$q$,'La fecha del respaldo no puede ser futura');

-- RF09 Indicadores
select pg_temp.probar('P46','RF09','El total de indicadores coincide con los incidentes','admin@quizaaro.test',
 $q$select soporte.indicadores_soporte() ->> 'total'$q$,(select count(*)::text from soporte.incidente),'v');
select pg_temp.probar('P47','RF09','Control comercial: pedidos, líneas y unidades coinciden con el corte','admin@quizaaro.test',
 $q$select (c->>'pedidos') || ' / ' || (c->>'lineas') || ' / ' || (c->>'unidades') from (select soporte.indicadores_comerciales() -> 'control' as c) x$q$,'10792 / 37216 / 65587','v');
select pg_temp.probar('P48','RF09','Control comercial: importe asignado coincide con el corte','admin@quizaaro.test',
 $q$select soporte.indicadores_comerciales() -> 'control' ->> 'importe'$q$,'4777161.37%','v');
update soporte.perfil set permiso_comercial = false where id = (select id from auth.users where email='admin@quizaaro.test');
select pg_temp.probar('P49','RF09','Los indicadores comerciales exigen permiso comercial','admin@quizaaro.test',
 $q$select soporte.indicadores_comerciales()$q$,'Sin permiso comercial para consultar pedidos');
update soporte.perfil p set permiso_comercial = o.permiso_comercial from _orig_perfil o where o.id = p.id;
select pg_temp.probar('P50','RF09','Personal no consulta indicadores comerciales','personal@quizaaro.test',
 $q$select soporte.indicadores_comerciales()$q$,'Solo el administrador consulta indicadores');

select caso, requisito, descripcion, esperado, obtenido, resultado,
       count(*) filter (where resultado = 'Correcto') over () || ' de ' || count(*) over () as resumen
from resultados_prueba order by caso;

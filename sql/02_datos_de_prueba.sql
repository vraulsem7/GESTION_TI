-- OPCIONAL: crea 8 incidentes de prueba en distintos estados para poblar los indicadores.
-- Son datos de prueba: indícalo así en el documento. Ejecutar una sola vez, después del script 01.
do $$
declare
  u_p uuid := (select id from auth.users where email = 'personal@quizaaro.test');
  u_s uuid := (select id from auth.users where email = 'soporte@quizaaro.test');
  u_a uuid := (select id from auth.users where email = 'admin@quizaaro.test');
  svc int[]; cats text[]; prios text[] := array['Baja','Media','Alta','Crítica'];
  i int; v bigint;
begin
  select array_agg(id_servicio order by id_servicio) into svc from soporte.servicio;
  select array_agg(nombre order by nombre) into cats from soporte.categoria;
  for i in 1..8 loop
    perform set_config('request.jwt.claims', json_build_object('sub', u_p, 'role', 'authenticated')::text, true);
    select soporte.registrar_incidente(svc[1 + (i % array_length(svc, 1))], 'Incidente de prueba ' || i,
      case when i % 2 = 0 then (select id_orden_origen from comercial.pedido order by id_orden_origen offset i * 37 limit 1) end) into v;
    if i > 2 then
      perform set_config('request.jwt.claims', json_build_object('sub', u_a, 'role', 'authenticated')::text, true);
      perform soporte.clasificar_asignar_incidente(v, cats[1 + (i % array_length(cats, 1))], prios[1 + (i % 4)], u_s);
    end if;
    perform set_config('request.jwt.claims', json_build_object('sub', u_s, 'role', 'authenticated')::text, true);
    if i > 4 then perform soporte.iniciar_atencion(v);
                  perform soporte.registrar_avance(v, 'Diagnóstico', 'Revisión inicial del componente afectado', null); end if;
    if i > 5 then perform soporte.registrar_solucion(v, 'Se corrigió la configuración', 'Funcionamiento normal comprobado'); end if;
    if i > 6 then
      perform set_config('request.jwt.claims', json_build_object('sub', u_p, 'role', 'authenticated')::text, true);
      perform soporte.verificar_solucion(v, true, 'Solución confirmada');
    end if;
    if i > 7 then
      perform set_config('request.jwt.claims', json_build_object('sub', u_s, 'role', 'authenticated')::text, true);
      perform soporte.cerrar_incidente(v);
    end if;
  end loop;
end $$;

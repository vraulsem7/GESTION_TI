-- Elimina los incidentes simulados [Demo] y sus eventos. El historial real no se toca.
alter table soporte.evento_incidente disable trigger trg_historial_inmutable;
delete from soporte.evento_incidente where id_incidente in (select id_incidente from soporte.incidente where descripcion like '[Demo]%');
delete from soporte.incidente where descripcion like '[Demo]%';
alter table soporte.evento_incidente enable trigger trg_historial_inmutable;

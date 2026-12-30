# UI — Roles y permisos

Editor de un rol en `/settings/roles`.

## 2026-12-30 — Asistente de accesos y una sola barra

Por qué: el encabezado no tenía flecha de regreso, la cuenta de permisos salía dos veces y las barras ocupaban casi un tercio de la pantalla.

- Encabezado estándar (`app-page-header`): regreso a Configuración, «Asistente» y «Nuevo rol». En la lista, una sola búsqueda.
- El detalle tiene una sola barra: nombre del rol, editar, eliminar, secciones con permiso, búsqueda, filtro, Expandir/Contraer y Guardar. Se acomoda al ancho del panel (`@container`), porque el asistente abierto lo angosta. Los permisos del rol solo se cuentan en la lista; en la barra salen mientras hay cambios sin guardar.
- En celular se ve la lista o el detalle, con «Roles» para volver.
- Corrección: renombrar un rol mandaba `permission_ids: []` y el servidor le quitaba todos los permisos. Ahora solo manda nombre y descripción.

Asistente (`app-access-assistant`, también en Usuarios):

- Solo lo ve quien tiene un rol administrador (Dirección) y si la empresa tiene el submódulo `access_assistant`. El servidor lo vuelve a revisar en cada llamada.
- Pide la contraseña para abrir. La sesión se cierra a los 10 minutos sin uso, a los 20 en total, al cerrar el panel o al salir de la página. Un reloj muestra lo que queda.
- Al terminar se borra la conversación y se avisa por qué se cerró. La llave vive solo en memoria (`access-session.service.ts`): recargar la página también la termina.
- Todo cambio sale como tarjeta y se guarda al confirmarla; después la lista y el detalle se actualizan solos.

## 2026-12-02 — Tarjeta móvil unificada

- Lista de roles con `.lp-card` (seleccionado con `--active`): nombre + estado de permisos (`.lp-status`); nº de permisos; descripción. Sin avatar de iniciales.

## 2026-11-27 — Texto del permiso

En cada permiso el texto en negrita es la descripción. El código (`sales_orders:approve`) queda abajo, en gris.

## 2026-11-27

Arriba del árbol: permisos asignados y cuántos módulos tienen al menos un permiso.

Filtros: **Todos**, **Asignados**, **Sin asignar**. **Contraer todo** cierra categorías y módulos. **Mostrar todo** los abre. La búsqueda sigue filtrando por nombre.

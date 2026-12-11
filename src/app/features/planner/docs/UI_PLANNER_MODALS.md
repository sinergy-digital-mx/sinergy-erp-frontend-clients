# UI — Modales del Planeador

Diálogos de `features/planner/components/` y su parcial `styles/_planner-modal.scss`. Referencia visual: modal "Crear cliente" (`features/customers/components/customer-edit-modal/`).

## 2026-12-10 — Envíos como notas en la vista del día

- La hoja tiene columnas de 250px (las que quepan). Cada envío se arrastra por su encabezado y se pega debajo (o entre) los de cualquier columna, como notas. Columna vacía: «Suelta un envío aquí».
- El acomodo se guarda por día en este equipo (localStorage planner.day_layout, últimos 40 días). Envíos nuevos van a la columna más corta. «Reacomodar» regresa al acomodo automático.
- Los pedidos se siguen arrastrando entre envíos; las listas de pedidos y las de columnas no se mezclan.

## 2026-12-10 — Arrastrar en la vista del día

- En pantalla completa se vuelven a arrastrar pedidos entre envíos y «Sin envío» (siempre visible). Usa los mismos arreglos y el mismo guardado del tablero; envíos con viaje ya iniciado no se mueven.
- Tarjeta: folio a la izquierda y estado hasta la derecha; ya no lleva fecha.

## 2026-12-10 — Vista del día con el estilo del planificador

- Se rehízo la pantalla completa del día: encabezado de una línea, bloques compactos por envío con su mismo color del planificador (punto de viaje, unidad y chofer en chips) y acomodados en columnas tipo hoja de control.
- Cada pedido es la misma tarjeta del planificador: número, cliente, «F» de facturada, folio de la orden, estado y fecha. Al tocarlo se abre la orden.
- iPad: el nombre del envío no se corta y las tarjetas miden al menos 40px.

## 2026-12-04 — Editar envío planeado

- Nuevo `planner-shipment-dialog` con el mismo formato (`plm-modal-panel`, 480px): nombre, día, unidad y chofer; footer con "Borrar envío" (confirmación en el mismo footer), Cancelar y Guardar. Envío en logística: día deshabilitado y sin borrar. Ver `UI_PLANNER.md`.

## 2026-12-02 — Modales con el formato nuevo

- **Semana siguiente** (`planner-move-week-dialog`): header de 56px con título, rango de la semana como subtítulo y cerrar de 32px; calendario de 7 días en el cuerpo; footer fijo (Cancelar ghost / Mover); radio 14px y pantalla completa en celular.
- Plantilla y estilos pasan a `.html/.scss`. Panel `plm-modal-panel` (vía `addPanelClass` y en `planner-board`), ancho 480px. Mismo resultado (`dialogRef.close(fecha)`).

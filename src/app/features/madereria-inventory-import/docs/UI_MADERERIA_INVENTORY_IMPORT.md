# UI — Importación de inventario (Maderería)

API y reglas: `sinergy-erp-backend-clients/src/api/madereria-inventory-import/docs/UI_MADERERIA_INVENTORY_IMPORT.md`.

## 2026-12-31 — Pregunta si se suma o se reemplaza

Motivo: antes solo avisaba que se sumaba. Si el almacén ya tiene existencia hay que elegir **Sumar** o **Reemplazar**; ninguna viene marcada y sin elegir no deja importar. Al cambiar de almacén se vuelve a preguntar. Se manda como `stock_mode`.

## 2026-12-31 — El borrado incluye siempre cotizaciones y cortes

Se quitó la casilla: cotizaciones, anticipos y cortes de caja salen en la lista y se borran siempre con lo demás. Todo es de prueba y no debe quedar nada a medias. La pantalla manda `include_quotations: true`.

## 2026-12-31 — Pantalla nueva, resultado y borrado de datos de prueba

- La página sigue `UI_LIST_PAGE_STANDARD.md` y usa signals.
- Si el almacén ya tiene existencia, avisa que importar suma y no reemplaza.
- Al terminar muestra los productos creados (código, unidad, precio, costo y cantidad) y permite bajarlos en Excel (`utils/import-result-excel.ts`).
- Botón «Borrar datos de prueba» arriba, solo si el API responde `can_reset`. Abre `organization-reset-dialog`: totales y hay que escribir ELIMINAR.

# UI — Importación de inventario (Maderería)

API y reglas: `sinergy-erp-backend-clients/src/api/madereria-inventory-import/docs/UI_MADERERIA_INVENTORY_IMPORT.md`.

## 2026-12-31 — Pantalla nueva, resultado y borrado de datos de prueba

- La página sigue `UI_LIST_PAGE_STANDARD.md` y usa signals.
- Si el almacén ya tiene existencia, avisa que importar suma y no reemplaza.
- Al terminar muestra los productos creados (código, unidad, precio, costo y cantidad) y permite bajarlos en Excel (`utils/import-result-excel.ts`).
- Botón «Borrar datos de prueba» arriba, solo si el API responde `can_reset`. Abre `organization-reset-dialog`: totales, casilla para cotizaciones y cortes, y hay que escribir ELIMINAR.

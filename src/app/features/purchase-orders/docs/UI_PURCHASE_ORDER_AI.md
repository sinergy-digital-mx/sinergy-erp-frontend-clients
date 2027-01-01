# UI — Crear orden de compra con IA

Pestaña en Órdenes de compra (`/purchase-orders/ai`). Pide `purchase_orders:Create` y `purchase_order_ai:Create`; sin ellos no sale la pestaña y la ruta regresa a la lista. Necesita la IA de la organización configurada.

## 2026-12-31 — Primera versión (Maderería)

Motivo: capturar la compra desde la factura del proveedor, igual que en ventas, con los gastos que usa Maderería.

- **Chat y borrador.** Se sube foto, PDF o Excel (hasta 6 archivos) o se escribe. El chat es el mismo de ventas: `core/components/ai-order/`. Mientras la IA contesta, el borrador no se edita. Se conserva al recargar.
- **Proveedor.** Si hay duda se elige de las opciones; también se puede crear. El pedimento solo se guarda con proveedor internacional.
- **Productos.** Encontrado, por elegir o sin encontrar. Una medida distinta nunca se elige sola. Lo que se confirma se recuerda por proveedor.
- **Unidad.** Si el documento trae otra («BF») y el producto se maneja en pieza, se confirma con «Usar Pieza». No se convierte la cantidad.
- **Costo.** Sin IVA. Si el documento no lo trae se propone el último del proveedor. Si el costo registrado está en otra moneda, no deja seguir (el servidor la rechazaría).
- **Gastos.** Concepto, importe sin IVA, moneda y «En la factura» (los cobra el mismo proveedor) o no (agente aduanal, naviera, fletera). La cuenta de gastos puede subirse después: se suma a la misma orden. El IGI se captura en la orden, en Costo real.
- **Totales.** Total de la factura comparado con el del documento, y costo final con las mismas cifras de la pestaña Costo real (`utils/purchase-ai-draft.util.ts`).
- **Factura repetida.** Avisa si ya está en otra orden; no bloquea.
- **Confirmación.** «Crear orden» abre el alta de siempre ya llena; nada se guarda antes. Al guardar se crean la orden y sus gastos. Si los gastos fallan, la orden queda creada y se pide capturarlos en Costo real.

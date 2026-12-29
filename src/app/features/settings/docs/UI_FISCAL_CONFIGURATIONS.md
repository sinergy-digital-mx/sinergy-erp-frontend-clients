# UI — Razones sociales y sucursales

Ruta `/settings/fiscal-configurations` (`?tab=finkok` abre la integración Finkok).
Componentes: `components/fiscal-configuration-list`, `fiscal-configuration-modal`, `branch-modal`,
`warehouse-detail-modal`, `finkok-integration-panel`. Estilos compartidos de los tres modales:
`styles/_fiscal-dialog.scss`.


## 2026-12-29 — Folios por razón social
- Casilla arriba de la lista (`components/folio-scope-setting`), visible con dos o más razones sociales. Encendida, órdenes, compras, cotizaciones, inventario, remisiones y facturas llevan una cuenta por razón social; muestra un ejemplo de cada una. Editar pide `FiscalConfiguration:Update`.
- Los folios ya dados no cambian.

## 2026-12-24 — Diálogo de quitar almacén en tarjetas
- 760px de ancho; una tarjeta por tipo de registro (2 columnas, 1 en móvil) con ícono, total y folios en etiquetas, y un bloque «Sale de → Mover todo a». Pedido porque la lista gris se veía apretada y sin estructura.

## 2026-12-24 — Quitar un almacén describe y mueve todo lo que tiene
- El diálogo lista lo que hay en el almacén con cantidad y folios (existencia, órdenes con producto apartado o por surtir, transferencias, compras, auditorías, cotizaciones, envíos, clientes, usuarios) y pide un solo destino. Al confirmar todo pasa a ese almacén y el viejo queda inactivo.
- Ya no se detiene por órdenes o transferencias pendientes ni por cantidad de lotes; solo si la sucursal no tiene otro almacén activo.
- Pedido porque había que surtir, cancelar o recibir todo antes de poder quitarlo.

## 2026-12-24 — Quitar un almacén mueve su inventario
- «Eliminar» en un almacén con movimientos abre `warehouse-removal-dialog`: dice cuánta existencia tiene, pregunta a qué almacén de la sucursal moverla y al confirmar crea la transferencia y lo deja inactivo. Uno nuevo o sin movimientos se quita de la lista como antes.
- Si algo lo impide (órdenes apartadas, transferencias sin recibir), el diálogo dice qué y con qué folios. Pedido porque al guardar salía el error genérico del servidor.

## 2026-12-21 — «Venta directa (sin caja)» por sucursal
- En el modal de sucursal sale la sección «Punto de venta» con la casilla «Venta directa (sin caja)», solo si la organización tiene el submódulo Venta directa. Apagada, esa sucursal usa POS Ventas y POS Caja. Se manda `pos_direct_sale` (1/0).
- Antes la venta directa era para toda la organización; La Góndola necesitaba Las Palmas sin caja y Otay con caja.

## 2026-12-18 — Pestañas de la razón social ordenadas por secciones
- Mismas pestañas; por dentro cada una tiene secciones con título. Datos fiscales: «Identidad fiscal» (razón social, RFC, tipo de persona, régimen, CP) y «Serie y estado». Configuraciones: «Impuestos» (IVA, IEPS) e «Inventario» (transferencias a otra razón social, predeterminada). Cotizaciones: «Vigencia» y «Anticipos» (factura de anticipo y anticipos solo desde Punto de venta). Pedido para que no quede todo revuelto.

## 2026-12-18 — «Anticipos solo desde Punto de venta» por razón social
- Nueva casilla en la pestaña de cotizaciones, junto a «Permitir factura de anticipo» (`advances_pos_only`). Con ella, el detalle de cotizaciones ya no muestra Pedir anticipo, Generar venta, Cancelar anticipo ni Factura de anticipo, y el de órdenes oculta Factura de anticipo y Aplicar anticipo. La API también rechaza esas acciones fuera de POS («Esta razón social maneja los anticipos solo desde Punto de venta.»).
- POS Ventas y Caja siguen igual: la venta de un anticipo se genera con `from_pos`. Convertir a venta y facturar o hacer notas de crédito sobre la orden no cambian.
- Activada para MADERERIA ZONA NORTE y MADERAS FINAS Y HERRAJES ZONA NORTE. Las demás empresas quedan como estaban.

## 2026-12-18 — Un solo ambiente de timbrado (Demo / Producción) para todo

- «Ambiente activo para timbrar» (Integración Finkok) ahora manda en todo lo que se timbra. Pasar a Producción pide confirmación.
- Se quitaron los botones Demo/Producción de cada pantalla. En su lugar va un aviso de solo lectura (`app-stamping-environment-badge`, `services/stamping-environment.service.ts`, endpoint `GET tenant/billing/finkok-configuration/stamping-environment`).
- El backend ignora el ambiente que mande la pantalla: `electronic-invoice.service.stamp`, `assertNoActiveProductionInvoice` y `carta-porte.service` usan el de la organización. Cancelar o consultar un CFDI sigue usando el ambiente en que se timbró.
- Puntos que timbran y quedan bajo este ambiente:

| Sección | Qué timbra | Pantalla que tenía selector |
|---|---|---|
| POS › Caja | Factura de venta («Generar factura») y factura de anticipo | Caja (`pages/payment`) |
| POS › Cotizar | Datos del anticipo que caja timbra después | Confirmar cotización (`pos-checkout-confirm-dialog`) |
| Cotizaciones | Abrir / cerrar anticipo | `advance-wizard-dialog` |
| Órdenes de venta | Factura de la orden | `sales-order-invoice-stamp-dialog` |
| Órdenes de venta | Factura de anticipo y factura de mercancía que lo aplica | `advance-invoice-dialog` |
| Órdenes de venta | Nota de crédito | `sales-order-credit-note-dialog` |
| Órdenes de venta | Complemento de pago (CEP) | Detalle de la orden |
| Logística | Carta porte | Detalle del viaje (`shipping-view`) |
| Contabilidad | Factura global | No tenía selector (iba por dominio) |
| Cancelaciones | Cancelar factura, anticipo, nota o carta porte | No cambia: usa el ambiente del CFDI |

- Por qué: elegir Demo/Producción en cada pantalla era propenso a errores; ahora se decide una vez por empresa.

## 2026-12-18 — Registrar en Finkok también sube el CSD

Con un RFC que ya existe en Finkok, **Registrar** ahora vincula y además le sube el CSD guardado (backend `registration.edit`). Antes solo vinculaba y el timbrado podía fallar con 720. Cambió el `title` del botón; usarlo también al renovar el certificado.

## 2026-12-08 — Pestaña Impuestos ahora se llama Configuraciones

- Ya no solo tiene impuestos: también transferencias entre razones sociales y la razón social predeterminada.

## 2026-12-08 — Razón social predeterminada

- Casilla "Razón social predeterminada" en la pestaña Configuraciones (`fiscal_configurations.is_default`, solo una por organización). Inventario la preselecciona si el empleado no tiene sucursales asignadas de otra razón social.

## 2026-12-02 — Rediseño y responsive

- **Lista** con la estructura base (`UI_LIST_PAGE_STANDARD.md`): header "Razones sociales" con tabs (Razones sociales / Integración Finkok) y "Nueva razón social"; stats con lo ya cargado (razones/activas, sucursales/almacenes, sin sello digital, timbrado pendiente; las dos últimas filtran); búsqueda (razón social, RFC, sucursal, ciudad) y filtro de estado sobre lo cargado, chips y botón de limpiar. Tabla densa ≥1280px (régimen y marcas de menú bajo el nombre, RFC, serie, sucursales/almacenes, sello digital, timbrado, vigencia, estado) y tarjetas `.lp-card` abajo (nombre · RFC · estado / sucursales · estado del CSD en rojo si falta / ciudad · serie · Finkok). El modelo no trae vencimiento del certificado, por eso se muestra el estado del CSD.
- **Modales** (razón social, sucursal, almacén) con la spec de modales: panel 14px, header 56px con cierre de 32px, tabs subrayadas, campos de 34px (16px en celular), 2 columnas (1 en celular), footer fijo Cancelar/Guardar con safe-area y pantalla completa abajo de 640px. El panel recibe `fd-dialog-panel` desde el propio modal (aplica también cuando se abre desde otras vistas).
- Razón social: tabs Datos fiscales · Sello y timbrado (nuevo: CSD + Finkok, antes iban en Configuración) · Impuestos · Cotizaciones · Público en general · Sucursales · Logo y color. `.cer`/`.key` y logo como zonas para soltar o elegir archivo con nombre y estado. Punto rojo en la pestaña con errores. Sucursales y almacenes como lista de filas (sin tabla con scroll horizontal).
- Sin cambios de comportamiento: mismas llamadas, validaciones (RFC, prefijo, CP, vigencia), permisos y flujos de Finkok. Estado de plantilla en signals (`activeTab`, `branches`, `warehouses`, `mapActive`). Por qué: la vista no seguía el estándar y en celular no se podía usar.

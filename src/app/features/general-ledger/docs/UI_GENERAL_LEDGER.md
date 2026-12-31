# UI — Contabilidad

Menú Finanzas → Contabilidad (`/general-ledger`). Una razón social a la vez, elegida en el encabezado. Estándar de vistas: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`. API: `src/api/general-ledger/docs/API_GENERAL_LEDGER.md` del backend.

## 2026-12-30 — Filtros en Cuentas
- Por qué: con más de mil cuentas había que cerrar los grupos uno por uno.
- «Cerrar todas» deja solo las cuentas principales; el mismo botón cambia a «Abrir todas». Después se puede abrir o cerrar cada una. No sale al buscar, porque ahí todo va abierto.
- Selector de cuenta principal: muestra solo esa y sus subcuentas. Respeta el tipo elegido.
- El buscador también encuentra por código SAT.

## 2026-12-30 — Paginador en todas las listas
- Por qué: solo Pólizas tenía páginas, con botones sueltos y sin total.
- Pólizas, Facturas recibidas, Bancos, Por pagar, Cuentas, Balanza y Devolución de IVA usan `app-list-pager`. Los totales suman todo, no solo la página.
- En Facturas recibidas y Bancos, «Elegir todas» toma las de la página que se ve. Bancos llega hasta 200 y Recibidas hasta 60 por envío; al llegar, avisa.

## 2026-12-30 — Bancos, por pagar, devolución de IVA y pestañas agrupadas

- **Bancos** (`pages/banks`): sube el estado de cuenta y ve cada movimiento con su póliza. Los cuatro números de arriba filtran: con póliza, falta su póliza, no está en el sistema, no aparece en el banco. `components/bank-movement-dialog` busca la póliza o crea el borrador, uno o varios a la vez.
- **Por pagar** (`pages/payables`): saldo por proveedor y días de atraso, contra lo que dice contabilidad. Al abrirlo (`components/payable-vendor-dialog`) salen sus facturas; se escribe el saldo que él reclama y dice la diferencia. Las de contado sin pagar van en rojo.
- **Devolución de IVA** (`pages/vat-refund`): factura, complemento y comprobante de cada pago. Se arrastran todos los archivos juntos y se acomodan solos. Descarga en ZIP, todo o lo elegido.
- **Póliza:** pestaña «Comprobantes de pago».
- **Facturas recibidas:** resumen de lo facturado y lo recibido por tipo, con canceladas.
- **Pestañas:** IVA junta IVA del mes y Devolución; Reportes junta resultados, balance general y balanza. Las rutas no cambian.

## 2026-12-29 — Agente de IA

- Botón **Preguntar a la IA** en el encabezado, en todas las pestañas. Usa la razón social y el mes abiertos.
- Contesta qué falta para cerrar, impuestos estimados, errores posibles, movimientos de una cuenta y todo lo de un cliente o proveedor.
- Prepara pólizas nuevas o cambios a borradores, contabiliza, cancela, elimina borradores y arma los del mes. También lee la foto o PDF de un comprobante.
- Todo cambio sale en una tarjeta con cargos y abonos; se guarda al confirmar y la pestaña se actualiza (`context.revision`).
- No cambia meses cerrados ni ya presentados al SAT, y explica por qué.
- Las sugerencias de registrar solo salen con permiso de crear.

## 2026-12-29 — Explicación de cada concepto

- Cada cuenta, total y columna de Contabilidad tiene una «i» con su explicación en lenguaje sencillo: al pasar el mouse o con un toque.
- Los textos están en `config/glossary.config.ts` y se buscan por nombre. Lo que la empresa dio de alta (clientes, proveedores, cuentas propias o renombradas) no lleva «i».
- `components/term-info` busca el término; el globo es `core/components/info-tip`. En `app-stat-strip` se usa `info` en cada número (`withInfo` lo llena).
- `glossary.config.spec.ts` revisa que todo término fijo de las plantillas esté explicado. La pestaña Configuración no lleva.

## 2026-12-29 — Facturas recibidas, guía visual y textos sin siglas

- **Facturas recibidas** (`pages/received`): lo que los proveedores facturaron, traído del SAT. Se eligen las que faltan y «Registrar» abre `expenses-dialog` ya lleno. Se pueden descartar y descargar. Subir el XML a mano sigue disponible.
- **Conexión con el SAT** (`components/sat-connection-dialog`): e.firma de la empresa, desde qué día y si deja borradores. Solo con permiso Configurar.
- **Cierre del mes**: instrucciones arriba (se pueden ocultar) y cada aviso dice qué significa y qué hacer.
- **Pólizas para el SAT** (`components/sat-entries-dialog`): XML con el número de la solicitud. Solo cuando el SAT las pide.
- **Cómo funciona** (`pages/guide`): guía de 11 láminas en lenguaje sencillo (sin dar por sabido ningún término contable); se avanza con botones o flechas.
- Los textos usan el nombre completo: «Declaración Informativa de Operaciones con Terceros», «impuesto sobre la renta», «complemento de pago». Se quedan IVA, SAT, RFC y XML.

## 2026-12-29 — Cierre del mes y gastos por XML

- **Cierre del mes** (`pages/closing`): qué falta antes de declarar, qué se presenta y cuándo vence, cómo salen el IVA y el ISR, y los proveedores de la DIOT. Descarga el catálogo, la balanza y la DIOT. «Ya la presenté» guarda fecha y folio del acuse; no envía nada al SAT.
- «Datos del año» guarda lo que da el contador: coeficiente de utilidad, pérdidas e IVA a favor.
- **Subir gastos** (`components/expenses-dialog`), en Pólizas: se arrastran los XML, se elige cuenta y fecha de pago, y queda un borrador por factura.
- En una póliza capturada a mano, «Repetir cada mes» deja una copia en borrador cada mes.
- Configuración → General → «Pólizas automáticas»: cada noche deja listos los borradores.

## 2026-12-23 — Balance general, balanza, IVA y auxiliar

- **Balance general** (`pages/balance-sheet`): activo a la izquierda, pasivo y capital a la derecha, al cierre del mes. La utilidad del año ya entra en el capital.
- **Balanza** (`pages/trial-balance`): saldo inicial, cargos, abonos y saldo final. Del mes o desde enero. Avisa si no cuadra.
- **IVA** (`pages/vat`): cobrado menos pagado por mes, a cargo o a favor.
- Un clic en cualquier cuenta abre su auxiliar (`account-movements-dialog`), que ahora muestra saldo inicial, final y de cada movimiento.
- `report-period` comparte el mes e «Incluir borradores» entre las pestañas. «Catálogo de cuentas» pasa a llamarse «Cuentas» en la pestaña.

## 2026-12-23 — Pantalla inicial en lenguaje claro

- Preguntas y opciones sin términos contables, con lo recomendado ya elegido. El costo se recomienda según el régimen (`recommendedCost`): «Cuando la vendes» en Régimen General; «Cuando la compras» en 612, 621 y 626.
- El modal de la «i» explica con un ejemplo de números, qué cambia en las deducciones según el régimen y si se puede cambiar después.
- Configuración → General usa los mismos nombres.

## 2026-12-23 — Ayuda en la pantalla inicial

- Cada pregunta de Inicio tiene una «i» que abre `ledger-help-dialog`: qué define, las dos opciones, cuándo conviene cada una y si se puede cambiar después. El costo trae un ejemplo con números.
- Los textos están en `config/start-help.config.ts`.

## 2026-12-23 — Primera versión

### Vistas
- **Inicio** (`ledger-start`): solo la primera vez. Tres decisiones (costo, clientes y proveedores, numeración) y se crea el catálogo.
- **Pólizas** (`pages/entries`): un mes a la vez. Las cartas filtran por tipo o borradores; «Sin póliza» abre lo que falta por contabilizar.
  - Generar pólizas: por regla, cuántos documentos hay y cuántas pólizas saldrían. «Necesitan atención» lista lo que no se puede contabilizar bien, por ejemplo ventas sin costo.
  - Detalle: movimientos, documentos con su CFDI, imprimir, Excel, editar, contabilizar, cancelar con motivo.
  - Editor: solo borradores. Se puede guardar sin cuadrar, pero no contabilizar.
- **Estado de resultados** (`pages/income-statement`): meses con datos, total y porcentaje de ventas. Un clic en el importe de una cuenta abre sus movimientos, y de ahí la póliza. En celular y tablet se ve un periodo a la vez. Avisa si un mes tiene ventas sin costo.
- **Catálogo de cuentas** (`pages/accounts`): árbol; las subcuentas de clientes y proveedores empiezan cerradas.
- **Configuración** (`pages/ledger-settings`): reglas de pólizas, cuenta de cada concepto y opciones generales. Se guarda todo junto.

### Estructura
- `LedgerContextService` lo provee `ledger-page`: razón social, mes, reglas y catálogo que comparten las pestañas.
- Estilos comunes en `styles/_ledger.scss`; los modales usan `accounting/styles/acc-modal`.
- Botones según permisos: `Create` genera y edita, `Post` contabiliza, cancela y cierra el mes, `Configure` cambia reglas y cuentas.

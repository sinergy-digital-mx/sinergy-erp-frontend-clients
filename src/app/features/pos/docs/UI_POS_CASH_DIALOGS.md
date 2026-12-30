# UI — POS: diálogos de caja con formato de modal

Diálogos de caja que usan el formato completo de "Crear cliente" en escritorio y celular: código de caja/vendedor (`components/seller-code-dialog/`) y corte parcial (`components/partial-shift-dialog/`).

Estilos: `sheet.pos-modal('<host>')` en `styles/_pos-modal.scss`, expuesto desde `styles/_pos-dialog-sheet.scss` (`@forward`). El mixin `pos-dialog-sheet` (solo celular) sigue igual para los demás diálogos.

## 2026-12-29 — Corte sin contar el fondo, total cobrado y cancelaciones con autorización
- Petición: la caja sin ventas salía con diferencia por el fondo, los anticipos no se veían en el total y los vendedores no deben cancelar.
- Cerrar corte: se cuenta **solo lo que se entrega**. Se manda `count_excludes_fund: true`. Si el saldo es 0 y no se cuenta nada, sale «Cuadra».
- **Total cobrado** = ventas + anticipos − crédito (`shiftCollectedTotals`, mismos cobros que el ticket). Antes el total de arriba sumaba órdenes asignadas, aunque no estuvieran cobradas.
- Pestaña **Cancelar** (`cancellation-requests-panel`): solo con la regla encendida en Configuración › Punto de venta. El cajero ve las solicitudes; quien tiene `sales_orders:delete` autoriza o rechaza.
- `cancellation-request-dialog`: motivo de la solicitud. Lo usan Caja, Folios y el detalle de la orden.

## 2026-12-22 — Cobrar créditos: órdenes en dólares sin factura
- El tipo de cambio del día aplica a toda orden en dólares, no solo a las ya facturadas (`usd_debt` sustituye a `usd_invoice`).

## 2026-12-22 — El resultado del corte ya no vuelve a mostrar el fondo
- Petición: la tabla ponía «Saldo sin fondo» y luego «Debe haber con fondo», y parecía que el fondo se sumaba otra vez.
- `cash-balance-table` (cierre y Caja esperada): Entró, parciales, gastos y **Saldo de caja**; al contar agrega **Contaste**, ya sin fondo, y un recuadro con la diferencia en pesos. El fondo solo se menciona al pie. Los ceros salen como «—».
- Los cobros sin efectivo van en lista, solo los que tuvieron importe.

## 2026-12-22 — Las ventas del corte van en su propia ventana
- «Ver ventas (n)» abre `shift-sales-dialog` encima del conteo, porque un corte puede traer cientos. Buscador por folio, cliente o forma de pago; encabezado y total fijos. Al buscar, el total es el de las ventas encontradas.
- Sustituye a `shift-sales-list`, que tomaba el lugar del conteo.

## 2026-12-22 — Ver las ventas del corte al contar
- Corte parcial y final: botón «Ver ventas (n)» bajo el resultado. La lista toma el lugar del conteo (sin perder lo contado) y «Volver a contar» regresa.
- `shift-sales-list`: ventas por parcial con cliente, pago, total y efectivo; resta salidas y parciales hasta llegar a «Hay en caja», sin fondo. Sustituye al recuadro plegable del parcial.

## 2026-12-22 — Contar con − / + y teclado; el corte se imprime solo
- `cash-count`: regresan los botones − y +. ↑ / ↓ suman o restan una pieza; Tab o Enter pasan al siguiente campo (Shift regresa). Los botones no reciben el Tab.
- Al registrar un parcial o cerrar el corte, el ticket sale directo a la impresora (`PosShiftPrintService.open(..., autoPrint)`) y queda abierto para reimprimir. Desde «Imprimir corte» se sigue revisando antes.
- El ticket del día lista todas las ventas del corte, separadas por parcial; el parcial lista las suyas con forma de pago y total.

## 2026-12-22 — Corte parcial y final en horizontal
- Petición: las ventanas iban en una sola columna, con campos enormes y las pestañas Pesos / Dólares rotas.
- Dos columnas (980px, `sheet.pos-shift-layout`): a la izquierda se cuenta y a la derecha va el resultado en vivo. Abajo de 860px, una columna.
- `cash-count`: pesos y dólares lado a lado, sin pestañas ni botones − / +. Cada fila es billete, piezas e importe. Enter y las flechas pasan al siguiente. Los campos llevan `capture-control`: los estilos generales de `styles.scss` los agrandaban.
- Corte parcial: «Hay en caja − Sacas ahora = Queda», sin fondo, y el total en pesos. Si se saca más de lo que entró, avisa pero deja registrar.
- Corte final: mientras no se cuente nada no sale un faltante; se avisa que cerrar así lo deja todo como faltante.
- `pos-modal`: en tablet las ventanas quedaban pegadas a la izquierda; ahora van centradas.

## 2026-12-22 — Corte: una sola diferencia y botones para imprimir
- Petición (junta Maderería Zona Norte): «Revisa el resultado» sin el fondo, una sola diferencia en pesos e imprimir el corte parcial y el global.
- Al cerrar se sigue contando toda la caja. La tabla resta el fondo: **Contado − Fondo = Se entrega**, y compara contra el saldo sin fondo. Los dólares se pasan a pesos con el tipo de cambio del día; sin tipo de cambio se muestran aparte (`shiftDifference`).
- «Imprimir corte» en Caja esperada y en Detalle del corte; «Imprimir» en cada parcial. Al registrar un parcial o cerrar el corte, el ticket se abre solo (`PosShiftPrintService`).
- Detalle del corte: si el saldo guardado al cerrar no es el que se calcula hoy, se avisa. La diferencia siempre es la del cierre.
- Vista previa del ticket: los 48 caracteres del papel caben en un renglón, también en el teléfono.

## 2026-12-12 — Detalle del corte: ojito del ticket
- En «Movimientos de caja» y en las ventas de cada parcial, el folio lleva el ojito para ver el ticket (como en las demás tablas con órdenes).

## 2026-12-12 — Detalle del corte: MXN junto a los pesos
- Donde salen pesos y dólares juntos, los pesos llevan «MXN» («$1,000.00 MXN + USD 100.00»). Los importes grandes de la cuenta llevan «MXN» y las columnas de la tabla de movimientos dicen «(MXN)».

## 2026-12-12 — Caja según las notas de contabilidad
- Componentes nuevos:
  - `cash-count`: contador de efectivo con pestañas Pesos / Dólares y el total en cada pestaña; billetes, monedas MXN ($10, $5, $2, $1), centavos a mano e importe por fila. Sin texto de ayuda.
  - `cash-balance-table`: tabla Pesos | Dólares con Fondo (aparte) · + Entró · − Parciales · − Salidas = Saldo sin fondo · Debe haber con fondo. Si recibe lo contado agrega Contado, Diferencia por moneda y Se entrega (contado − fondo). Abajo, el total en pesos al TC.
- **Caja esperada** (POS › Cortes) usa la tabla: ahora salen fondo, cobrado y retiros en USD.
- **Corte parcial**: formato de modal con espacios, monedas y «Total retirado en pesos» (pesos + USD × TC). Las ventas desde el parcial anterior van plegadas.
- **Cerrar corte del día (final)**: paso 1, contar toda la caja (con el fondo); paso 2, la tabla compara pesos y dólares por separado. El fondo ya no se entrega ni cuenta en el saldo.
- **Salida de dinero**: separación entre campos y comentario de 3 renglones.
- Barra: «Corte parcial (retiro)» y «Cerrar corte del día» (resaltado), con tooltip de qué hace cada uno.
- Detalle del corte: cada parcial con dólares muestra también su total en pesos.

## 2026-12-12 — Detalle del corte más claro
- Petición: la vista confundía. `shift-ledger` ahora va en este orden:
  - El fondo, en una línea gris aparte.
  - La cuenta: **Entró en efectivo − Salidas − Retirado en parciales = Debe haber en caja** (sin fondo). Al cierre agrega «Se entregó» y «Diferencia».
  - **Movimientos de caja** con la columna «Saldo en caja» después de cada movimiento.
  - **Cortes parciales**, solo si los hay y plegables, con las ventas que cubre cada uno.
  - Al final, **Abonos a crédito**, en una caja punteada «Aparte · no suman al corte».
- Se quitaron el bloque «Después del último parcial» y la sección de salidas. Las salidas ya salen en los movimientos.

## 2026-12-11 — Cortes: fondo aparte, dólares y salida de dinero
- Barra de Caja: **Fondo** (pesos + USD, aparte) y **Saldo caja** (sin fondo, USD al tipo de cambio). Botón nuevo **Salida de dinero** (`cash-outflow-dialog`): pesos o dólares, motivo Gasto o Vale y comentario obligatorio; sin autorización.
- Abrir corte: el fondo viene en $1,000 y USD 100 para confirmar.
- Corte parcial: muestra pesos, dólares y **total en pesos** al tipo de cambio, y las órdenes que entraron desde el parcial anterior.
- Cerrar corte: fondo aparte, salidas restadas, saldo sin fondo y **se entrega** = contado − fondo.
- Pestaña Cortes: cada parcial con sus órdenes; bloques de salidas de dinero y abonos a crédito.
- Detalle del corte (`shift-ledger`): resumen, parciales con órdenes, salidas, abonos y movimientos de caja.

## 2026-12-04 — Código de caja compacto en celular

- `seller-code-dialog`: en celular (< 640px) ya no es pantalla completa; es una tarjeta de ~420px arriba de la pantalla para que el teclado no la tape.
- El código se teclea grande y centrado (tipo PIN, 22–24px).

## 2026-12-02 — Modales con el formato nuevo

- Header de 56px (título + subtítulo, X fantasma de 32px), cuerpo 16px 20px como único scroll, etiquetas arriba (13px/500), campos `.pdm-input` de 34px (40px y letra de 16px en <640px), footer fijo con zona segura (Cancelar fantasma / primario), radio 14px y sombra suave; pantalla completa en <640px.
- Corte parcial: Pesos / Dólares como pestañas subrayadas fijas; los contadores de billetes no cambian (en celular crecen a 40px con letra de 16px).
- Ancho 480px en ambos (`maxWidth: '95vw'`, `maxHeight: '90vh'`). Siguen con `panelClass: 'pos-dialog-panel'` y dentro del overlay del POS; el panel se ubica con `:has(<host>)`.
- La X hace lo mismo que Cancelar. Validaciones, `disableClose` y resultados sin cambios.

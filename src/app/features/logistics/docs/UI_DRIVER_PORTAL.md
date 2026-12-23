# UI — Portal del chofer (`pages/driver-portal/`, ruta `/driver-portal`)

Vista móvil para el chofer: su envío asignado, las órdenes y el pre-reporte de cada entrega. API: `src/api/driver-portal/docs/API_DRIVER_PORTAL.md` (backend).

## 2026-12-23 — Reposiciones
- La parada de una reposición sale con folio `OSV-…-R1` y solo los productos que faltan. Se reporta igual, con su propia foto y firma. Sin cambios de pantalla.

## 2026-12-23 — Proceso de entrega por orden
- Lista tipo app (`pages/driver-portal/`): fecha en español arriba (flechas o calendario), mapa fijo que se esconde con una flecha y abajo solo se mueve la lista. Pines y números: verde reportada, rojo pendiente. Los productos se ven al abrir la orden.
- Orden aparte (`pages/driver-order/`, ruta `/driver-portal/:shippingId/orders/:stopId`): ver productos → «Iniciar entrega» → cada producto Completo / Parcial / Nada → foto y firma. Todo empieza en Completo. Parcial y Nada abren `components/delivery-reason-sheet/` con cantidad y motivo **de ese producto**. «No se entregó nada» pone un motivo a todos. El resultado de la orden sale de sus productos.
- Motivos: buen estado, merma, no venía en la unidad, no había quién recibiera, otro (con texto).
- `DriverTripStore`: datos compartidos, avisos de Logística (órdenes o viajes que cambiaron) y actualización en vivo. Sin señal, el reporte se guarda en el teléfono (IndexedDB, `DeliveryOutboxService`) y se envía solo; si el servidor lo rechaza se explica en la orden. Lo marcado a medias se conserva si sale de la app.
- Por qué: pueden ser 20 productos por orden y el motivo es de cada producto, no de toda la orden.

## 2026-12-08 — Creación (LOG-01)

- Ruta propia `/driver-portal` (fuera de las pestañas de Logística) con permiso `DriverPortal:ViewMenu|Read`; menú lateral "Mis entregas"; si es el único módulo del usuario, entra directo al iniciar sesión. El Portal de empleado (`features/employee-portal`) es de RH (perfil, vacaciones), por eso no se mezcló.
- Pantalla: resumen del envío (unidad, fecha, barra `5/10 entregadas`), chips si tiene más de un envío activo, y una tarjeta por orden con "Cómo llegar" (Google Maps), "Llamar" y "Reportar".
- Formulario: Entregada / Parcial / No entregada (botones de 44px). Parcial y no entregada piden motivo: cliente ya no lo quiere (buen estado), mal estado, u otro + nota. Parcial pide la cantidad entregada por producto y muestra lo que regresa.
- Evidencia: foto (cámara trasera, se reduce a 1600 px JPEG antes de subir) y/o firma (`components/signature-pad/`). Al menos una.
- El reporte queda "pendiente de aprobación" hasta que un operador lo revisa en Retorno de unidad; se puede corregir mientras no esté aprobado.
- Estado en signals (sin zone.js); fechas `MMM d yy`.

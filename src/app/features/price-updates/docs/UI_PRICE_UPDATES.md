# UI — Actualización de precios

## 2026-12-29 — Fecha y hora de entrada en vigor, hoja compacta y chat a un lado

Motivo: los precios deben cambiar solos a cierta hora; con una lista la hoja se estiraba y la unidad quedaba lejos del precio.

- **Programar.** Al crear el borrador se pone fecha y hora (opcional). «Publicar» pregunta **Ahora** o **Programar fecha y hora**. La hora es de Tijuana.
- **Programada** (azul): se publica sola. Mientras tanto no se edita; «Quitar programación» la regresa a borrador y «Cambiar hora» la mueve. Si no se pudo publicar a su hora, lo dice.
- La fecha del borrador por sí sola no publica nada: hay que confirmarla en «Publicar».
- **Hoja compacta.** Cada lista mide hasta 8rem y el producto toma más ancho con pocas listas (`sheetWidth`). El precio nunca se corta.
- **IA.** El chat ya no tapa la hoja y la lista se vuelve a leer al aplicar un cambio. «Ver borrador» abre otro borrador sin salir de la pantalla (antes no cambiaba).

## 2026-12-29 — Varios borradores, envío fijo y formato con IA

Motivo: ver 1300 productos para trabajar una lista de 70 no servía, y enviar listas dependía de tener una versión.

- **Varios borradores** a la vez. Una lista que ya está en otro sale bloqueada con «Ya está en el borrador X» y enlace para quitarla ahí.
- **Solo sus productos.** La hoja trae los que tienen precio en las listas elegidas, sin repetir. «Agregar producto» suma uno que aún no tiene. En «Listas» se agregan o quitan listas.
- **Envío de listas** (`/price-updates/lists`, permiso `price_updates:Send`) es pestaña y opción del menú. Siempre muestra las listas activas con los precios en uso; filtros Por enviar, Con formato propio y En borrador; bitácora abajo.
- **Botón IA** en cada lista (`price-list-format-dialog`): se escribe cómo se quiere o se adjunta un Excel, PDF o foto de ejemplo. A la derecha sale la vista previa y se baja un PDF o Excel de prueba. Se guarda para toda la lista o para un cliente, y se usa en descargas y correos.
- En la versión queda la pestaña **Archivos** con el PDF y Excel de esa versión.

## 2026-12-29 — Agente de IA de precios

- Botón **Preguntar a la IA** en Listas de precio, en el borrador y en Costos de compra. La conversación sigue al cambiar entre ellas.
- De un producto dice precio por lista, últimas compras, costo de Compras, si va al alza o a la baja, cuánto se gana y qué precio conviene.
- También lista lo que se vende al costo, lo que falta por ajustar y lo que no tiene precio.
- Cambia precios (fijo, por margen, por porcentaje o el recomendado), trae costos, guarda el costo de Compras, crea el borrador y publica. Cada cambio sale en una tarjeta con antes y después.
- Ventas usa el precio nuevo hasta publicar.

## 2026-12-22 — Versiones del costo, nota de Compras y ventana del producto

Motivo: no se sabía qué costo se estaba usando ni de qué fecha, la nota de Compras no llegaba a la hoja y las tarjetas ocupaban mucha pantalla.

- **Versiones del costo.** Cada cambio de costo o de nota en Costos de compra es una versión (v1, v2…) con costo, cambio, fecha, quién y nota. El historial guarda todas; guardar lo mismo no crea otra.
- **Costo en uso.** La hoja muestra la fecha del costo de Compras y la ventana dice «Compras · v3 · Dec 22 26», quién y su nota. El kilo muestra lo de su caja. Si hay uno más nuevo, sale «Nuevo 320 · Traer».
- **Nota de Compras** en amarillo bajo el nombre. No salía si se guardaba sin cambiar el costo. Ya no se copia al borrador: se lee de la versión en uso. La nota de la ventana es ahora **Nota de precios** (azul).
- **Precios.** La ventana dice cuántos cambiaron y siempre muestra el precio anterior. «Ver historial» abre las versiones del costo y los precios de las últimas 12 listas publicadas.
- **Margen y precio van ligados** en ambos sentidos y en la unidad de la columna, también en listas sin precio, en el kilo que sale de su caja y en las que copian a otra. En estas dos últimas solo cambia ese precio. Escribir el margen lo guarda para el producto; escribir el precio solo muestra el margen que resulta.
- Las tarjetas de la hoja ahora son **filtros** a la derecha de «Listas»; en celular se deslizan.

## 2026-12-23 — Costos de compra: una lista viva; el borrador decide cuándo traerlos

Motivo: Compras actualiza su lista todos los días, como en Drive. Lo que se versiona es el precio, y una lista guardada debe conservar el costo con el que se hizo.

- Guardar un costo ya no toca el borrador ni recalcula precios. Reemplaza lo dicho abajo sobre «entra al borrador abierto».
- Si Compras cambia un costo con un borrador abierto, la hoja avisa cuántos productos cambiaron («Ver cuáles», «Traer todos») y en la columna Compras sale «Nuevo 360 · Usar».
- «Usar» trae el de ese producto (o el de su caja) y recalcula sus precios. «Traer todos» respeta los costos ajustados a mano. El botón «Actualizar costos» ahora es **Traer costos**.
- Un borrador nuevo empieza con el último costo. Al publicar, sus costos quedan fijos; si faltaba traer alguno, la ventana de publicar lo dice.
- La pestaña «Versiones» se llama **Listas de precio** y se reescribió Cómo funciona.

## 2026-12-22 — Costos de compra

Motivo: Compras tiene su hoja con el último costo de cada producto (280 por caja) y Precios calcula a partir de ese dato. Antes solo se capturaba dentro del borrador y en el renglón del kilo no se veía de dónde salía.

- Vista nueva **Costos de compra** (`/price-updates/costs`, permiso `price_updates:Costs`): costo, observaciones, costo anterior, quién y cuándo, e historial. Guarda al salir de la celda; Enter baja al siguiente producto.
- El costo vive fuera de las versiones. Al guardarlo entra al borrador abierto y recalcula ese producto si el costo cambió. **Lo publicado no se mueve** y el siguiente borrador empieza con el último.
- Un rango («250/290») no se acepta como costo: va en Observaciones.
- En la hoja, la columna **Compras** muestra el dato tal cual (280 por caja, también en el kilo) y **Costo base** el resultado (29.7872, ÷ 9.4). El candado marca un costo ajustado solo en el borrador.
- La hoja del borrador lee los costos nuevos cada 60 segundos, si no hay una ventana abierta.
- «Sin compra» ahora es **Sin costo**: productos sin costo de Compras ni orden recibida.
- Ventana del producto: el costo va siempre en el mismo orden (costo por caja, kilos por caja, costo por kilo) y abajo el anterior y el de Compras.

## 2026-12-22 — Verdulería: precios del 13 al 19 de diciembre (datos)

- Se cargaron en el borrador #1 los precios del Excel de Listas Generales: 832 precios cambiados. No se publicó.
- 46 precios de 20 productos quedaron igual porque no tienen dato seguro en el archivo.

## 2026-12-22 — Precio como en el Excel de Listas Generales

- El costo se captura **por la presentación de compras** (caja, docena, saco) y se indica cuánto trae: «caja de 24 Mazo». En la hoja sale «por caja» bajo el costo base.
- **Margen por producto y lista.** Escribir el margen en la ventana lo guarda para ese producto; el encabezado de la lista dice «Por producto».
- El precio se redondea: de 5 en 5 desde $100, a peso desde $10 y a 50 centavos abajo de eso. Primero se redondea la caja y después se divide.
- **Producto ligado a otro**: el kilo sale de la caja (÷ 9.4), el kilo de albahaca de la libra (× 2.2), la cebolla pelada de la cebolla (+ $6). Su costo no se captura; el número sí se puede cambiar.
- **Lista que copia a otra**: sale «= L5» junto al nombre y toma ese precio.
- **Nota de compras** por producto y versión («Posible incremento», «300/350»). Se ve en amarillo bajo el nombre.
- En un precio se puede escribir una división: `485/24`.
- **Al alza** y **A la baja** comparan el costo base con el anterior; si no cambió, la última compra contra la previa.
- Las ligas entre productos y las listas que copian se cargan por datos; la pantalla aún no permite crearlas.

## 2026-12-22 — Ventana del producto más compacta

- Costo base y compras a la izquierda; a la derecha una línea por lista, sin scroll. Inputs de 26px: llevan `capture-control` porque el estilo general de `styles.scss` los agrandaba.
- Se quita «Vigente» bajo cada precio. El precio anterior sale tachado con su % solo si cambió. En la hoja la columna se llama **Base ant.**
- Sin compras se muestra solo una nota corta, sin recuadro.

## 2026-12-22 — Costo base, alza/baja y ventana con todas las listas

- Se quita el promedio de C1 y C2 (en verdura el costo cambia mucho entre compras). Columnas de costos: **Vigente**, **Últ. compra** y **Costo base**.
- **Últ. compra** sale en rojo si va al alza y en verde si va a la baja contra la compra anterior (en el tooltip). Filtros nuevos: **Al alza** y **A la baja**.
- Clic en el costo base o en un precio abre `components/product-price-editor` bajo esa columna: dice qué producto se edita y trae el costo base y todas las listas visibles, con margen y precio editables. Las listas bloqueadas salen solo de lectura.
- Al cambiar el base se recalculan las listas con margen; después se ajusta a mano. «Margen: …» regresa al precio del margen.
- Guarda todo junto con Enter, «Guardar» o al tocar fuera; Esc y «Cancelar» descartan. ↑↓ mueven 1 (Shift 10, Alt 0.10).
- Se elimina `price-assistant` (slider, sugeridos y fórmula).

## 2026-12-11 — Asistente de precio (sugeridos, slider y fórmula)
- Al editar una celda de precio sale un asistente flotante (`components/price-assistant`): precio en vivo con % contra el anterior y margen sobre costo.
- **Sugeridos**: varios valores a elegir (margen de la lista, anterior, actual, C1/C2/mayor + margen, redondeado y el mismo precio en otras listas). Clic elige, doble clic guarda.
- **Slider** con marcas de cada sugerido y del costo; botones − / +. En la celda, ↑↓ suben o bajan 1 (Shift 10, Alt 0.10).
- **Fórmula**: tomar C1, C2, PC, mayor de C1/C2, precio anterior o actual + margen % (por defecto el de la lista) + redondeo (.00 / .50 / .90). La base y el redondeo se recuerdan.
- Guarda con Enter, «Guardar», «Aplicar fórmula» o al salir; Esc cancela.

## 2026-12-09 — Verdulería: listas del Excel VTI (datos)

- Se borraron las listas viejas (Hoteleros, Precio Comercal, Precio Mayoreo, Menudeo, Especiales; 9 precios, sin clientes ni órdenes). El borrador Semana 49 queda con Lista 5–8 (L5–L8), Grupo Demaj, La Espadaña y Lion Fish, sembrado con sus precios actuales (1,650).

## 2026-12-09 — Menú del producto y precio actual

- Clic en el nombre del producto: menú con "Configuración de producto" (abre el modal del catálogo, como en Inventario).
- Si la versión no trae precio en una celda, se ve en gris el precio actual del catálogo (`actual $…`); al editar arranca con ese valor.
- "Vigente" sin PC muestra "Sin PC" (no hay versión vigente para ese producto).

## 2026-12-08 — Listas, nombre y margen desde el engrane "Listas"

Antes el margen solo se capturaba en Productos → Listas de precios y la hoja decía "Sin margen". Ahora, en borrador, el engrane **Listas** tiene por lista un botón de ajustes para cambiar **nombre** y **margen %** (vacío = sin margen), y abajo **Agregar lista**: agrega una lista activa que no esté en el borrador o crea una nueva con nombre y margen. La lista agregada queda visible y editable. El margen se guarda en la lista de precios; después se usa **Aplicar márgenes**.

## 2026-12-06 — Encabezados L1, L2… con nombre al tocar

Las listas salen como `L1`, `L2`… para no ocupar espacio. El nombre, el margen y si se modifica aparecen en un globo al pasar el mouse o al tocar el encabezado (iPad); un toque fuera lo cierra. En las tarjetas (celular/iPad) el nombre va junto a `L1`.

## 2026-12-06 — Paginación web en la hoja

En escritorio la hoja usaba el paginador de tarjetas (‹ Anterior · Siguiente ›). Ahora, desde 1280px, usa la paginación de tablas de `app-datatable-wrapper`: rango (`1–40 de 377 productos`), **Por página** (20/40/80/100) y ‹ 1 / 10 › pegado a la hoja. En celular y iPad se queda el paginador de tarjetas.

## 2026-12-06 — Hoja densa para hasta 7 listas

La hoja no cabía con muchas listas y el editor de precio crecía. Cambios:

- Producto en 12.5rem: nombre en una línea y abajo código · unidad base (Inactivo en gris).
- Costos en 4 columnas: Vigente, C1, C2 y PC con el Δ% debajo.
- **Una columna por lista** con sus unidades apiladas (unidad a la izquierda, precio a la derecha). Ya no hay sub-columnas Base / 2ª unidad. El precio anterior va en el tooltip y el cambio se marca con ▲/▼.
- Anchos fijos (`table-layout: fixed`): las listas se reparten el espacio. Con 7 listas cabe desde 1280px.
- El editor ocupa la misma línea del precio, sin crecer.
- Hover en filas, encabezados, costos y cada línea de precio.

## 2026-12-06 — Versiones de listas de precio

El módulo pasa de una hoja que escribía directo en `product_prices` a **versiones semanales** que incluyen todas las listas. Así se revisa en borrador y se publica de una vez.

- `/price-updates`: lista de versiones con pestañas **Versiones** y **Cómo funciona** (`?tab=guide`, guía dentro del módulo). Botón **Nueva versión** o **Continuar borrador**.
- `/price-updates/:id`: hoja de la versión con pestañas **Precios** y **Envíos** (`?tab=sends`).
  - Columnas: Vigente, C1, C2, PC, Δ y, por lista, Base y 2ª unidad. El precio anterior se ve tachado, con una flecha.
  - Filtros por stats: todos, costo cambió, precio cambió, sin compra, sin precio.
  - Engrane **Listas** (`list-picker`): el ojo muestra u oculta la lista (se guarda en `localStorage` `pu.visibleLists`). El lápiz o candado decide si se modifica en el borrador (se guarda en la versión).
  - Acciones: Actualizar costos, Aplicar márgenes, Descartar, Publicar, Enviar listas.
- **Envíos**: por lista se descarga PDF o Excel y se envía por correo a los clientes asignados o a un correo libre. Abajo queda la bitácora.
- Diálogos: `new-version-dialog`, `publish-dialog`, `send-dialog`, `confirm-dialog`. Debajo de 768px se abren como hoja inferior.
- Se eliminaron `price-update-page` y `price-update.service.ts`. La regla de `main-layout.scss` ahora apunta a `app-price-list-version-page`.
- Permisos nuevos en el front: `publish` y `send`.

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) la hoja llena el alto libre y la tabla se desplaza por dentro (barra horizontal visible abajo), sin los altos calculados con `100vh`. Regla `&:has(> app-price-update-page)` en `main-layout.scss`.

# UI — Correos masivos

Campañas de correo por organización. Ruta `/marketing`, menú Comercial. API: `src/api/bulk-emails/docs/API_BULK_EMAILS.md` del backend.

## 2026-12-31 — Diseño con IA y pantalla nueva

Por qué: pedir el correo con palabras en lugar de llenar un formulario; la pantalla anterior no gustó.

- **Pedirlo:** en la lista, la caja «¿Qué correo quieres mandar?» abre el editor y la IA empieza sola (`history.state.prompt`).
- **Editor** (`pages/campaign-editor`): dos pasos, «Correo» y «A quién va». Panel a la izquierda y correo en grande a la derecha; abajo de 1100px, una cosa a la vez.
- **Con IA** (`components/design-chat`): conversación con fotos, ejemplos y dictado. Tocar una parte del correo dirige el cambio a esa parte. Si falla, lo escrito regresa a la caja. Sin llave de IA avisa y manda a `/settings/ai`.
- **A mano** (`components/design-editor`): colores, letra y bloques (portada, texto, foto, botón, tarjetas, lista, recuadro, datos). También acepta HTML propio.
- **Deshacer:** cambios de la IA y agregar, mover o quitar bloques.
- **A quién va** (`components/audience-step`): total a la vista y aviso de contactos importados.
- Los borradores del formato anterior se convierten a bloques al abrirlos.
- **Vista previa:** el marco de bloques comparte origen para medir y saber qué se tocó, pero no ejecuta código; el HTML propio va en un marco cerrado.

## 2026-12-31 — Módulo nuevo

Por qué: mandar un mismo correo a clientes, prospectos o una lista, con la cuenta de Resend de la organización. Reemplaza la página «en desarrollo».

- **Campañas** (`pages/campaigns`): lista con estado, enviados, abiertos, clics y bajas.
- **Escribir** (`pages/campaign-editor`): a quién va, asunto y mensaje, o HTML propio, con vista previa al lado. Se guarda solo; al crear el borrador cambia la dirección a `/marketing/:id`.
- **A quién va:** clientes y prospectos, todos o por grupo, más correos pegados (también dos columnas de Excel). Dice cuántos lo recibirán y quién queda fuera.
- **Aviso de contactos importados:** si el origen del prospecto dice «import», advierte antes de enviar. No bloquea.
- **Enviar** (`components/launch-dialog`): ahora o programado. Pide confirmar que las personas dieron permiso.
- **Resultados** (`pages/campaign-results`): cada conteo filtra la lista. Se actualiza sola mientras envía; se puede detener, reanudar, cancelar o duplicar.
- **Bajas** (`pages/suppressions`) y **Configuración** (`pages/email-settings`): empresa, dirección, logo, tope diario y seguimiento de entregas.
- La vista previa va en un marco sin permisos: el HTML pegado no puede ejecutar nada.

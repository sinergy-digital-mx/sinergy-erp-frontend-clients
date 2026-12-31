# UI — Correos masivos

Campañas de correo por organización. Ruta `/marketing`, menú Comercial. API: `src/api/bulk-emails/docs/API_BULK_EMAILS.md` del backend.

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

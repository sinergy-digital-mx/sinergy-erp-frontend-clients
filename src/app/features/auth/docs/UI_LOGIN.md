# UI — Login

## 2026-12-23 — Fondo sin divisiones en iPhone

Los círculos del fondo usaban `filter: blur` y iOS los pintaba por cuadros. Ahora son degradados del mismo fondo, sin capas aparte. En celular el fondo termina en `#eef2ff`, igual que `<html>`, para que no se vea la franja blanca de abajo, y "Correo" mide lo mismo que "Contraseña".

## 2026-12-07 — Elegir organización

Si el usuario tiene acceso a varias organizaciones, después de la contraseña aparece "¿A qué organización quieres entrar?": una tarjeta por organización con inicial y nombre, y la última usada marcada (`localStorage`: `sinergy_erp_last_organization`). "Usar otra cuenta" regresa al formulario. Con una sola organización, entra directo como antes.

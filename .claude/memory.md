# Memoria reciente (últimos 4 días)

Resumen de los cambios importantes, un bloque por día (`## AAAA-MM-DD`, el más nuevo arriba).
Los días con más de 4 días de antigüedad se borran solos al empezar cada sesión (`.claude/hooks/podar-memoria.mjs`).
Lo que tiene que durar más va en `CLAUDE.md`, no acá. Lo actualiza el skill `gc`.

## 2026-12-03
- **Stock por color con cantidad** (migración 21): `productos.stock_colores` = { color: cantidad } (color ausente = no se controla; 0 = sin stock). Se descuenta al vender (suelto o dentro de una box del mismo color) y vuelve al cancelar. Una box no se vende en un color si a algún producto le falta; sin ningún color, agotada. Admin → Catálogo: casillero por color. (`sin_stock` de la migración 20 quedó sin uso.)
- **Conejo de peluche** = producto `conejo` (inactivo, $0, solo para el stock de la Especial Manolito). No activarlo.
- **Volvió el peine** (migración 22, deshace la 19): Bienvenida y Especial con su contenido y fotos por color originales (las fotos con zapatitos/sonajero quedaron en el repo, sin usar).
- Envío al interior: departamento (18, sin Montevideo) + localidad obligatorios; dirección solo a domicilio. Se guarda en `direccion` ("Agencia DAC: Salto, Salto"). Pick-up ahora es **zona Tres Cruces** (la FAQ de envíos todavía dice Cordón: no tocada).
- Pedidos manuales: el armado acepta portachupete (modelo y nombre).
- Vigente: admin = Resumen · Catálogo · Pedidos · Producción (`pedidos.taller`, pagados, rojo/amarillo/verde) · Finanzas (`pedidos.pagado`, tabla `cierres`, primer cierre 11/11) · Cupones · Historial · Ajustes. Pedidos manuales ("+ Nuevo pedido", `pedidos.manual`, sin mails, no vencen, solo esos se editan). Promo 10% (`precio_anterior`), 12 cuotas sin interés, numeración con 1 adelante, vencimiento 18:00 del día siguiente (reclamo 4 h sin acortar), estado "pronto" para retiro, rastreo DAC, carrito abandonado a las 24 h.
- Railway → Data → Query agrega `LIMIT`: una consulta por vez, sin `;`, UPDATE/DELETE como `WITH x AS (... RETURNING ...) SELECT * FROM x`. Las consultas y el deploy a prod los hace el usuario.
- **Pendiente:** verificar webhooks de MP (200); FAQ "2 horas" y "zona Cordón" (no tocar sin que lo pidan); seguridad (backups Postgres, `npm audit fix`, 2FA, CSP, captcha).


# Memoria reciente (últimos 4 días)

Resumen de los cambios importantes, un bloque por día (`## AAAA-MM-DD`, el más nuevo arriba).
Los días con más de 4 días de antigüedad se borran solos al empezar cada sesión (`.claude/hooks/podar-memoria.mjs`).
Lo que tiene que durar más va en `CLAUDE.md`, no acá. Lo actualiza el skill `gc`.

## 2026-12-03
- **Stock por color con cantidad** (migración 21): `productos.stock_colores` = { color: cantidad } (color ausente = no se controla; 0 = sin stock). Se descuenta al vender (suelto o dentro de una box del mismo color) y vuelve al cancelar. Una box no se vende en un color si a algún producto le falta; sin ningún color, agotada. Admin → Catálogo: casillero por color. (`sin_stock` de la migración 20 quedó sin uso.)
- **Conejo de peluche** = producto `conejo` (inactivo, $0, solo para el stock de la Especial Manolito). No activarlo.
- **Boxes (al 2026-12-03):** Bienvenida = manta, **zapatitos**, trapito, porta (migración 23; fotos `box-bienvenida-zapatitos[-celeste|-beige].jpg`). Especial Manolito = con **peine** + conejo (migración 22), fotos nuevas por color. Mini box suma color **Blanco** y el babero suelto suma **Beige y Blanco** (migración 24). Detalles especiales: beige con foto propia (`box-dulce-llegada-beige.jpg`), ya no comparte con verde. Fotos nuevas de Mini/Especial/babero reemplazadas (mismos nombres).
- **Pendiente:** subir al bucket de prod las fotos nuevas antes del deploy (`./scripts/subir-imagenes.sh produccion --dryrun`): babero, mini-box(+beige, +blanco), especial ×3, bienvenida-zapatitos-celeste/beige, dulce-llegada-beige.
- Envío al interior: departamento (18, sin Montevideo) + localidad obligatorios; dirección solo a domicilio. Se guarda en `direccion` ("Agencia DAC: Salto, Salto"). Pick-up ahora es **zona Tres Cruces** (la FAQ de envíos todavía dice Cordón: no tocada).
- Pedidos manuales: el armado acepta portachupete (modelo y nombre).
- Vigente: admin = Resumen · Catálogo · Pedidos · Producción (`pedidos.taller`, pagados, rojo/amarillo/verde) · Finanzas (`pedidos.pagado`, tabla `cierres`, primer cierre 11/11) · Cupones · Historial · Ajustes. Pedidos manuales ("+ Nuevo pedido", `pedidos.manual`, sin mails, no vencen, solo esos se editan). Promo 10% (`precio_anterior`), 12 cuotas sin interés, numeración con 1 adelante, vencimiento 18:00 del día siguiente (reclamo 4 h sin acortar), estado "pronto" para retiro, rastreo DAC, carrito abandonado a las 24 h.
- Railway → Data → Query agrega `LIMIT`: una consulta por vez, sin `;`, UPDATE/DELETE como `WITH x AS (... RETURNING ...) SELECT * FROM x`. Las consultas y el deploy a prod los hace el usuario.
- **Pendiente:** verificar webhooks de MP (200); FAQ "2 horas" y "zona Cordón" (no tocar sin que lo pidan); seguridad (backups Postgres, `npm audit fix`, 2FA, CSP, captcha).


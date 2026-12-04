import pg from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import { PRODUCTOS, BOXES } from './seed.js';

// Las fechas (tipo date) llegan como texto 'YYYY-MM-DD', no como Date con zona horaria
pg.types.setTypeParser(1082, v => v);

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Falta DATABASE_URL (en desarrollo: docker compose up -d, ver backend/.env.example)');

export const pool = new pg.Pool({
  connectionString: url,
  // La red interna de Railway no usa SSL; la URL pública sí (DATABASE_SSL=true)
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  // DB_SCHEMA: los tests usan un esquema aparte para no tocar los datos de desarrollo
  options: process.env.DB_SCHEMA ? `-c search_path=${process.env.DB_SCHEMA}` : undefined,
  max: 10,
});

// ---------- Consultas y transacciones ----------
// Dentro de tx(), q() usa automáticamente la conexión de la transacción (AsyncLocalStorage):
// no hace falta pasar la conexión de función en función.
const enTx = new AsyncLocalStorage<pg.PoolClient>();

export async function q<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await (enTx.getStore() ?? pool).query(sql, params)).rows;
}
export async function q1<T = any>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await q<T>(sql, params))[0];
}
export async function tx<T>(fn: () => Promise<T>): Promise<T> {
  if (enTx.getStore()) return fn(); // ya estamos dentro de una transacción
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await enTx.run(c, fn);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

// ---------- Esquema ----------
const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS productos (
    id             text PRIMARY KEY,
    nombre         text NOT NULL,
    descripcion    text,
    precio         integer NOT NULL CHECK (precio >= 0),
    colores        jsonb,                -- array o NULL si no tiene colores
    personalizable boolean NOT NULL DEFAULT false, -- lleva nombre del bebé
    foto           text,
    stock          integer,              -- cantidad cargada (se guarda aunque no se controle)
    controla_stock boolean NOT NULL DEFAULT false, -- false = "Ignorar stock": se vende sin mirar la cantidad
    activo         boolean NOT NULL DEFAULT true,
    orden          integer GENERATED ALWAYS AS IDENTITY
  );

  CREATE TABLE IF NOT EXISTS boxes (
    id       text PRIMARY KEY,
    nombre   text NOT NULL,
    precio   integer NOT NULL CHECK (precio >= 0),
    items    jsonb NOT NULL,             -- lo que trae, para mostrar
    colores  jsonb,                      -- colores en que viene (el cliente elige uno); NULL = sin elección
    foto     text,
    etiqueta text,                       -- ej. "PREMIUM"
    activo   boolean NOT NULL DEFAULT true
  );

  -- Productos que trae cada box: venderla descuenta su stock
  CREATE TABLE IF NOT EXISTS box_productos (
    box_id      text NOT NULL REFERENCES boxes(id),
    producto_id text NOT NULL REFERENCES productos(id),
    cantidad    integer NOT NULL DEFAULT 1 CHECK (cantidad > 0),
    orden       integer GENERATED ALWAYS AS IDENTITY,
    PRIMARY KEY (box_id, producto_id)
  );

  CREATE TABLE IF NOT EXISTS usuarios (
    id     integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email  text NOT NULL,
    nombre text NOT NULL,
    hash   text NOT NULL,                -- scrypt (nunca la contraseña)
    rol    text NOT NULL DEFAULT 'cliente' CHECK (rol IN ('cliente', 'admin')),
    creado timestamptz NOT NULL DEFAULT now(),
    notif_vistas timestamptz             -- admin: última vez que abrió las notificaciones
  );
  CREATE UNIQUE INDEX IF NOT EXISTS usuarios_email ON usuarios (lower(email));

  CREATE TABLE IF NOT EXISTS sesiones (
    token_hash text PRIMARY KEY,         -- sha256 del token de la cookie
    usuario_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    vence      bigint NOT NULL           -- milisegundos (Date.now())
  );

  CREATE TABLE IF NOT EXISTS pedidos (
    id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    creado        timestamptz NOT NULL DEFAULT now(),
    estado        text NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('pendiente','pagado','pronto','enviado','entregado','cancelado')),
    nombre        text NOT NULL,
    telefono      text NOT NULL,
    email         text NOT NULL,
    direccion     text,
    entrega       text NOT NULL CHECK (entrega IN ('cadeteria','pickup','interior')),
    pago          text NOT NULL CHECK (pago IN ('transferencia','abitab_redpagos','prex_midinero','mercadopago')),
    items         jsonb NOT NULL,        -- copia de lo comprado con su precio en ese momento
    subtotal      integer NOT NULL,
    recargo       integer NOT NULL DEFAULT 0,
    total         integer NOT NULL,
    mp_payment_id text,
    usuario_id    integer REFERENCES usuarios(id), -- NULL = compra sin cuenta
    token_pago    text,                  -- sha256 del token para ver los datos de pago y subir el comprobante
    comprobante   text,                  -- clave del archivo privado (bucket o disco) del comprobante de pago
    comprobante_tipo   text,
    comprobante_subido timestamptz,      -- con comprobante, el pedido no vence: queda en revisión
    cupon         text,                  -- código de descuento usado (ver cupones)
    descuento     integer NOT NULL DEFAULT 0,
    origen        text,                  -- de dónde llegó: utm_source del link (instagram, …) o el sitio de referencia (google)
    campana       text,                  -- utm_campaign del link (qué publicación o promo)
    vence         timestamptz            -- plazo para pagar fijado a mano (ej. al reclamar el pago); NULL = el normal según el medio
  );

  -- Códigos de descuento (admin → Cupones)
  CREATE TABLE IF NOT EXISTS cupones (
    codigo   text PRIMARY KEY,           -- en mayúsculas
    tipo     text NOT NULL CHECK (tipo IN ('porcentaje','monto')),
    valor    integer NOT NULL CHECK (valor > 0),
    minimo   integer NOT NULL DEFAULT 0, -- compra mínima
    usos_max integer,                    -- NULL = sin límite
    usos     integer NOT NULL DEFAULT 0, -- pedidos no cancelados que lo usaron
    vence    date,                       -- último día válido (hora de Uruguay); NULL = no vence
    activo   boolean NOT NULL DEFAULT true,
    creado   timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS pedidos_pendientes ON pedidos (creado) WHERE estado = 'pendiente';

  -- Métricas de uso: contadores por día, sin datos personales ni cookies
  CREATE TABLE IF NOT EXISTS eventos (
    dia  date NOT NULL,
    tipo text NOT NULL,
    ref  text NOT NULL DEFAULT '',       -- página, box o producto según el tipo
    n    integer NOT NULL DEFAULT 0,
    PRIMARY KEY (dia, tipo, ref)
  );

  -- Historial: quién cambió qué y cuándo (precios, stock, fotos, estados de pedidos)
  CREATE TABLE IF NOT EXISTS historial (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cuando     timestamptz NOT NULL DEFAULT now(),
    autor      text NOT NULL,             -- email del admin, "cliente", "sistema" o "mercadopago"
    entidad    text NOT NULL,             -- producto | box | pedido
    entidad_id text NOT NULL,
    accion     text NOT NULL,             -- crear | editar | foto | estado
    cambios    jsonb NOT NULL DEFAULT '{}' -- { campo: [antes, después] }
  );
  CREATE INDEX IF NOT EXISTS historial_entidad ON historial (entidad, entidad_id, cuando DESC);
  CREATE INDEX IF NOT EXISTS historial_cuando ON historial (cuando DESC);

  -- Ajustes editables desde el admin (ej. datos bancarios para transferencias)
  CREATE TABLE IF NOT EXISTS ajustes (
    clave text PRIMARY KEY,
    valor jsonb NOT NULL
  );

  CREATE TABLE IF NOT EXISTS migraciones (
    n        integer PRIMARY KEY,
    aplicada timestamptz NOT NULL DEFAULT now()
  );
`;

// ---------- Migraciones: cambios a bases que ya tienen datos ----------
// Para cambiar la estructura o el catálogo de una base existente, agregar una función AL FINAL.
// Cada una corre una sola vez (se anota en la tabla migraciones). No borrar ni reordenar.
const MIGRACIONES: (() => Promise<void>)[] = [
  // 1: precios nuevos de las boxes (commit "Nuevos precios de las boxes") y etiqueta PREMIUM.
  // Solo si siguen con el valor viejo exacto: no pisa lo que se haya editado desde el admin.
  async () => {
    const precios: [string, number, number][] = [
      ['mini-box', 890, 990], ['dulce-llegada', 1490, 1390], ['esencial', 1490, 1590], ['dulce-suenos', 1590, 1690],
      ['primeros-mimos', 1990, 1790], ['pequeno-tesoro', 2190, 2090], ['especial-manolito', 3190, 3290],
    ];
    for (const [id, viejo, nuevo] of precios) {
      const r = await q('UPDATE boxes SET precio = $1 WHERE id = $2 AND precio = $3 RETURNING id', [nuevo, id, viejo]);
      if (r.length) await registrar('migración', 'box', id, 'editar', { precio: [viejo, nuevo] });
    }
    await q("UPDATE boxes SET etiqueta = 'PREMIUM' WHERE id = 'especial-manolito' AND etiqueta = 'COMPLETA'");
  },
  // 3 (abajo) agrega los colores de las boxes.
  // 2: pagos manuales (transferencia, Abitab, Prex): token del pedido y comprobante subido por el cliente
  async () => {
    await q(`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS token_pago text, ADD COLUMN IF NOT EXISTS comprobante text,
      ADD COLUMN IF NOT EXISTS comprobante_tipo text, ADD COLUMN IF NOT EXISTS comprobante_subido timestamptz`);
  },
  // 3: colores de cada box (el cliente tiene que elegir uno al comprar). Se toman del catálogo inicial
  async () => {
    await q('ALTER TABLE boxes ADD COLUMN IF NOT EXISTS colores jsonb');
    for (const b of BOXES) await q('UPDATE boxes SET colores = $1 WHERE id = $2 AND colores IS NULL', [JSON.stringify(b.colores), b.id]);
  },
  // 4: códigos de descuento en los pedidos (la tabla cupones la crea el esquema)
  async () => {
    await q('ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cupon text, ADD COLUMN IF NOT EXISTS descuento integer NOT NULL DEFAULT 0');
  },
  // 5: el babero suelto ("Armá tu box") viene en rosa, celeste o verde (sin beige ni estampado)
  async () => {
    await q(`UPDATE productos SET colores = '["Rosa", "Celeste", "Verde"]' WHERE id = 'babero'`);
  },
  // 6: el sonajero se elige entre los dos de la foto (va en el campo color, como opción)
  async () => {
    await q(`UPDATE productos SET colores = '["Conejito aro", "Conejito bastón"]' WHERE id = 'sonajero'`);
  },
  // 7: notificaciones del admin (qué ya vio)
  async () => {
    await q('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS notif_vistas timestamptz');
  },
  // 8: de dónde llegó cada pedido (métricas "De dónde vienen las ventas")
  async () => {
    await q('ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS origen text, ADD COLUMN IF NOT EXISTS campana text');
  },
  // 9: plazo de pago propio por pedido (al reclamar el pago se dan 4 h más desde el mail)
  async () => {
    await q('ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS vence timestamptz');
  },
  // 10: carritos abandonados (mail para recuperarlos, ver abandonos.ts)
  async () => {
    await q(`CREATE TABLE IF NOT EXISTS carritos_abandonados (
      email       text PRIMARY KEY,            -- en minúsculas
      items       jsonb NOT NULL,
      token       text NOT NULL UNIQUE,        -- link del mail que devuelve el carrito
      actualizado timestamptz NOT NULL DEFAULT now(),
      enviado     timestamptz                  -- cuándo se mandó el mail; NULL = todavía no
    )`);
  },
  // 11: estado "pronto" (pronto para retirar, solo retiro) y código de rastreo de DAC (envío al interior)
  async () => {
    await q(`ALTER TABLE pedidos DROP CONSTRAINT IF EXISTS pedidos_estado_check,
      ADD CONSTRAINT pedidos_estado_check CHECK (estado IN ('pendiente','pagado','pronto','enviado','entregado','cancelado')),
      ADD COLUMN IF NOT EXISTS rastreo text`);
  },
  // 12: los pedidos vencen a las 18:00 del día siguiente y el plazo se guarda al crearlos; los pendientes que no lo tienen pasan a la regla nueva
  async () => {
    await q(`UPDATE pedidos SET vence = ((creado AT TIME ZONE 'America/Montevideo')::date + 1 + time '18:00') AT TIME ZONE 'America/Montevideo'
      WHERE estado = 'pendiente' AND vence IS NULL`);
  },
  // 13: los números de pedido siguen con un 1 adelante (pedido de la dueña): si el último fue el 15, el próximo es el 116, después 117…
  async () => {
    await q(`SELECT setval(pg_get_serial_sequence('pedidos', 'id'), ('1' || (COALESCE(MAX(id), 0) + 1))::int - 1, true) FROM pedidos`);
  },
  // 14: precio anterior (se muestra tachado en la web) y promo: todo 10% más barato, redondeado a 10 ($1590 → $1430)
  async () => {
    for (const t of ['productos', 'boxes']) {
      await q(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS precio_anterior integer`);
      await q(`UPDATE ${t} SET precio_anterior = precio, precio = (ROUND(precio * 0.9 / 10) * 10)::int WHERE precio_anterior IS NULL`);
    }
  },
  // 15: Finanzas. pedidos.pagado = cuándo se confirmó el pago (los ya pagados lo toman del historial; si no hay, la fecha del
  // pedido). cierres = cortes de caja (retiros de plata): cada uno guarda los totales de su período, así no cambian después
  async () => {
    await q('ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS pagado timestamptz');
    await q(`UPDATE pedidos p SET pagado = COALESCE((SELECT MIN(h.cuando) FROM historial h WHERE h.entidad = 'pedido' AND h.entidad_id = p.id::text
        AND h.accion = 'estado' AND h.cambios->'estado'->>1 = 'pagado'), p.creado)
      WHERE p.pagado IS NULL AND p.estado IN ('pagado', 'pronto', 'enviado', 'entregado')`);
    await q(`CREATE TABLE IF NOT EXISTS cierres (
      id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      hasta    timestamptz NOT NULL UNIQUE,   -- el corte: entra lo pagado hasta este momento (desde el cierre anterior)
      total    integer NOT NULL,
      pedidos  integer NOT NULL,
      por_pago jsonb NOT NULL,                -- [{ pago, total, pedidos }]
      nota     text,                          -- ej. "Retiro del banco"
      autor    text NOT NULL,
      creado   timestamptz NOT NULL DEFAULT now()
    )`);
  },
  // 16: primer cierre de caja: el retiro del 11/11/2026 (fin del día, hora de Uruguay). Solo en bases con pagos hasta esa
  // fecha (producción, staging): en una base vacía no hay nada que cerrar
  async () => {
    const hasta = '2026-11-11T23:59:59-03:00';
    const pagados = `FROM pedidos WHERE estado IN ('pagado', 'pronto', 'enviado', 'entregado') AND COALESCE(pagado, creado) <= $1`;
    await q(`INSERT INTO cierres (hasta, total, pedidos, por_pago, nota, autor)
      SELECT $1, COALESCE(SUM(total), 0)::int, COUNT(*)::int,
        COALESCE((SELECT json_agg(x ORDER BY x.total DESC) FROM (SELECT pago, SUM(total)::int AS total, COUNT(*)::int AS pedidos ${pagados} GROUP BY pago) x), '[]'),
        'Retiro del 11/11', 'sistema'
      ${pagados} AND NOT EXISTS (SELECT 1 FROM cierres) HAVING COUNT(*) > 0`, [hasta]);
  },
  // 17: pedidos cargados a mano en el admin (Instagram, WhatsApp…): manual = quién lo cargó (NULL = de la web).
  // Pueden no tener email ni teléfono
  async () => {
    await q('ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS manual text, ALTER COLUMN email DROP NOT NULL, ALTER COLUMN telefono DROP NOT NULL');
  },
  // 18: estado interno de producción (admin → Producción): quién trabaja el pedido lo marca. No se le muestra al cliente
  async () => {
    await q(`ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS taller text NOT NULL DEFAULT 'pendiente'
      CHECK (taller IN ('pendiente', 'trabajando', 'completado'))`);
  },
  // 19: sin stock de peine de bamboo: la Bienvenida lleva zapatitos y la especial Manolito un sonajero en su lugar (foto nueva)
  async () => {
    const cambios = [
      { box: 'bienvenida', nuevo: 'zapatitos', foto: 'box-bienvenida-zapatitos.jpg', items: ['Manta de muselina', 'Zapatitos tejidos', 'Trapito de apego', 'Portachupete personalizado'] },
      { box: 'especial-manolito', nuevo: 'sonajero', foto: 'box-especial-manolito-sonajero.jpg', items: ['Manta de muselina', 'Babero de algodón', 'Zapatitos tejidos', 'Sonajero de tela', 'Conejo de peluche', 'Portachupete personalizado'] },
    ];
    for (const c of cambios) {
      await q("DELETE FROM box_productos WHERE box_id = $1 AND producto_id = 'peine'", [c.box]);
      await q('INSERT INTO box_productos (box_id, producto_id) SELECT $1, $2 WHERE EXISTS (SELECT 1 FROM boxes WHERE id = $1) ON CONFLICT DO NOTHING', [c.box, c.nuevo]);
      await q('UPDATE boxes SET items = $2, foto = $3 WHERE id = $1', [c.box, JSON.stringify(c.items), c.foto]);
    }
  },
  // 20: stock por color: qué colores de cada producto no hay (sí/no, aparte de la cantidad). Una box no se vende en un color
  // si alguno de sus productos no tiene ese color
  async () => {
    await q(`ALTER TABLE productos ADD COLUMN IF NOT EXISTS sin_stock jsonb NOT NULL DEFAULT '[]'`);
  },
  // 21: stock por color con cantidad: stock_colores = { color: cantidad } (un color que no está = no se controla).
  // Los colores marcados sin stock pasan a 0. Y el conejo de peluche de la especial Manolito pasa a ser un producto
  // (solo para esa box, no se vende suelto) para poder llevar su stock; arranca sin controlar para no dejarla agotada
  async () => {
    await q('ALTER TABLE productos ADD COLUMN IF NOT EXISTS stock_colores jsonb');
    await q(`UPDATE productos SET stock_colores = (SELECT jsonb_object_agg(c, 0) FROM jsonb_array_elements_text(sin_stock) c)
      WHERE stock_colores IS NULL AND sin_stock <> '[]'`);
    if (await q1("SELECT 1 FROM boxes WHERE id = 'especial-manolito'")) {
      await q(`INSERT INTO productos (id, nombre, descripcion, precio, activo, foto) VALUES ('conejo', 'Conejo de peluche',
        'Conejo de peluche suave y seguro, el compañero ideal para abrazar.', 0, false, NULL) ON CONFLICT DO NOTHING`);
      await q(`INSERT INTO box_productos (box_id, producto_id) VALUES ('especial-manolito', 'conejo') ON CONFLICT DO NOTHING`);
    }
  },
  // 22: vuelve el peine de bamboo: la Bienvenida y la especial Manolito vuelven a lo original (deshace la 19), con sus fotos por color
  async () => {
    const cambios = [
      { box: 'bienvenida', sale: 'zapatitos', foto: 'box-bienvenida.jpg', items: ['Manta de muselina', 'Set de peine', 'Trapito de apego', 'Portachupete personalizado'] },
      { box: 'especial-manolito', sale: 'sonajero', foto: 'box-especial-manolito.jpg', items: ['Manta de muselina', 'Babero de algodón', 'Zapatitos tejidos', 'Cepillo y peine de madera', 'Conejo de peluche', 'Portachupete personalizado'] },
    ];
    for (const c of cambios) {
      if (!await q1('SELECT 1 FROM boxes WHERE id = $1', [c.box])) continue;
      await q('DELETE FROM box_productos WHERE box_id = $1 AND producto_id = $2', [c.box, c.sale]);
      await q("INSERT INTO box_productos (box_id, producto_id) VALUES ($1, 'peine') ON CONFLICT DO NOTHING", [c.box]);
      await q('UPDATE boxes SET items = $2, foto = $3 WHERE id = $1', [c.box, JSON.stringify(c.items), c.foto]);
    }
  },
  // 23: la Bienvenida vuelve a llevar zapatitos en lugar del peine (fotos nuevas rosa, celeste y beige). La especial Manolito sigue con peine
  async () => {
    if (!await q1("SELECT 1 FROM boxes WHERE id = 'bienvenida'")) return;
    await q("DELETE FROM box_productos WHERE box_id = 'bienvenida' AND producto_id = 'peine'");
    await q("INSERT INTO box_productos (box_id, producto_id) VALUES ('bienvenida', 'zapatitos') ON CONFLICT DO NOTHING");
    await q("UPDATE boxes SET items = $1, foto = 'box-bienvenida-zapatitos.jpg' WHERE id = 'bienvenida'",
      [JSON.stringify(['Manta de muselina', 'Zapatitos tejidos', 'Trapito de apego', 'Portachupete personalizado'])]);
  },
  // 24: color blanco: el babero suma beige y blanco ("Armá tu box") y la Mini box suma blanco (su babero va del color de la box)
  async () => {
    const sumar = (tabla: string, id: string, colores: string[]) => q(`UPDATE ${tabla} SET colores = colores || (
      SELECT COALESCE(jsonb_agg(c), '[]') FROM jsonb_array_elements_text($2::jsonb) c WHERE NOT colores ? c) WHERE id = $1`, [id, JSON.stringify(colores)]);
    await sumar('productos', 'babero', ['Beige', 'Blanco']);
    await sumar('boxes', 'mini-box', ['Blanco']);
  },
];

// Crea las tablas, aplica migraciones y carga el catálogo inicial si la base está vacía.
// El lock evita que dos instancias del server lo hagan a la vez (ej. durante un deploy).
export async function iniciarDb() {
  await tx(async () => {
    await q('SELECT pg_advisory_xact_lock(4242)');
    await q(ESQUEMA);
    const hechas = new Set((await q<{ n: number }>('SELECT n FROM migraciones')).map(r => r.n));
    for (const [i, migrar] of MIGRACIONES.entries()) {
      if (hechas.has(i + 1)) continue;
      await migrar();
      await q('INSERT INTO migraciones (n) VALUES ($1)', [i + 1]);
    }
    if (!(await q1('SELECT 1 FROM productos LIMIT 1'))) {
      for (const p of PRODUCTOS) {
        await q('INSERT INTO productos (id, nombre, descripcion, precio, colores, personalizable, foto, activo) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
          [p.id, p.nombre, p.descripcion, p.precio, p.colores && JSON.stringify(p.colores), p.personalizable, p.foto, p.activo]);
      }
      for (const b of BOXES) {
        await q('INSERT INTO boxes (id, nombre, precio, items, foto, etiqueta, colores) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [b.id, b.nombre, b.precio, JSON.stringify(b.items), b.foto, b.etiqueta, JSON.stringify(b.colores)]);
        for (const p of b.productos) await q('INSERT INTO box_productos (box_id, producto_id) VALUES ($1, $2)', [b.id, p]);
      }
    }
  });
}

// ---------- Historial ----------
// Llamar dentro de la misma transacción que el cambio: así nunca queda un cambio sin registrar (ni al revés)
export type Autor = string; // email del admin, 'cliente', 'sistema', 'mercadopago'
export const registrar = (autor: Autor, entidad: 'producto' | 'box' | 'pedido' | 'ajustes' | 'cupon' | 'cierre', id: string | number, accion: string, cambios: Record<string, unknown> = {}) =>
  q('INSERT INTO historial (autor, entidad, entidad_id, accion, cambios) VALUES ($1, $2, $3, $4, $5)',
    [autor, entidad, String(id), accion, JSON.stringify(cambios)]);

// { campo: [antes, después] } solo con lo que cambió
export function diferencias<T extends Record<string, unknown>>(antes: T, despues: T, campos: (keyof T)[]) {
  const d: Record<string, [unknown, unknown]> = {};
  for (const c of campos) if (JSON.stringify(antes[c]) !== JSON.stringify(despues[c])) d[c as string] = [antes[c], despues[c]]; // por contenido (listas)
  return d;
}

// ---------- Catálogo ----------
export type Producto = {
  id: string; nombre: string; descripcion: string | null; precio: number;
  colores: string[] | null; personalizable: boolean; foto: string | null;
  activo: boolean; precioAnterior: number | null; // tachado en la web si es mayor que el precio (promo)
  stockColores: Record<string, number> | null; // { color: cantidad }; un color que no está no se controla
  sinStock: string[]; // colores en 0 (no se venden)
  stock: number | null;   // el que usan las ventas: null = sin límite (no se controla)
  stockCargado: number | null; controlaStock: boolean; // lo que se edita en el admin
};
export type Componente = { id: string; nombre: string; cantidad: number; stock: number | null; colores: string[] | null; stockColores: Record<string, number> | null };
// Colores en 0 (o menos) de un producto con stock por color
export const coloresAgotados = (sc: Record<string, number> | null) => Object.entries(sc ?? {}).filter(([, n]) => n <= 0).map(([c]) => c);
export type Box = {
  id: string; nombre: string; precio: number; items: string[]; colores: string[] | null;
  foto: string | null; etiqueta: string | null; activo: boolean; precioAnterior: number | null;
  coloresSinStock: string[];
  componentes: Componente[]; agotada: boolean; // agotada = algún producto que trae no tiene stock suficiente
};

// Stock que usan las ventas, en SQL: NULL si el producto tiene "Ignorar stock"
export const STOCK_SQL = 'CASE WHEN controla_stock THEN COALESCE(stock, 0) END';

const toProducto = ({ controla_stock, orden: _orden, precio_anterior, sin_stock: _sinStock, stock_colores, ...r }: any): Producto => ({
  ...r, precioAnterior: precio_anterior, stockColores: stock_colores ?? null, sinStock: coloresAgotados(stock_colores), stock: controla_stock ? (r.stock ?? 0) : null, stockCargado: r.stock, controlaStock: controla_stock,
});

// Cada box con sus componentes en una sola consulta
const SELECT_BOX = `SELECT b.*, COALESCE((
    SELECT json_agg(json_build_object('id', p.id, 'nombre', p.nombre, 'cantidad', bp.cantidad, 'stock', CASE WHEN p.controla_stock THEN COALESCE(p.stock, 0) END,
      'colores', p.colores, 'stockColores', p.stock_colores) ORDER BY bp.orden)
    FROM box_productos bp JOIN productos p ON p.id = bp.producto_id WHERE bp.box_id = b.id
  ), '[]') AS componentes
  FROM boxes b`;
// coloresSinStock: colores de la box que no se venden porque a algún producto le falta ese color.
// agotada: falta cantidad de algún producto, o no queda ningún color
const toBox = ({ precio_anterior, ...r }: any): Box => {
  const comps = r.componentes as Componente[];
  const coloresSinStock = ((r.colores ?? []) as string[]).filter(color => comps.some(c => c.colores?.includes(color) && coloresAgotados(c.stockColores).includes(color)));
  return {
    ...r, precioAnterior: precio_anterior, coloresSinStock,
    agotada: comps.some(c => c.stock !== null && c.stock < c.cantidad) || (!!r.colores?.length && coloresSinStock.length === r.colores.length),
  };
};

export const productos = {
  todos: async (soloActivos = true): Promise<Producto[]> =>
    (await q(`SELECT * FROM productos ${soloActivos ? 'WHERE activo' : ''} ORDER BY orden`)).map(toProducto),
  uno: async (id: string): Promise<Producto | undefined> => {
    const r = await q1('SELECT * FROM productos WHERE id = $1', [id]);
    return r && toProducto(r);
  },
};

export const boxes = {
  todas: async (soloActivas = true): Promise<Box[]> =>
    (await q(`${SELECT_BOX} ${soloActivas ? 'WHERE b.activo' : ''} ORDER BY b.precio, b.id`)).map(toBox),
  una: async (id: string): Promise<Box | undefined> => {
    const r = await q1(`${SELECT_BOX} WHERE b.id = $1`, [id]);
    return r && toBox(r);
  },
};

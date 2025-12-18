import { Pool } from "pg";

import { OrderInput, OrderRecord } from "./models";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  // eslint-disable-next-line no-console
  console.warn(
    "DATABASE_URL is not set. Database operations will fail until it is configured."
  );
}

export const pool = new Pool({
  connectionString: databaseUrl
});

type ParsedDbConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
};

function parseDatabaseConfig(urlString: string): ParsedDbConfig | null {
  try {
    const url = new URL(urlString);
    const database = url.pathname.replace(/^\/+/, "");
    if (!database) {
      return null;
    }
    return {
      host: url.hostname,
      port: url.port ? Number(url.port) : 5432,
      user: url.username,
      password: url.password,
      database
    };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("Failed to parse DATABASE_URL:", err);
    return null;
  }
}

async function ensureDatabaseExists(urlString: string) {
  const config = parseDatabaseConfig(urlString);
  if (!config) return;

  const { database, ...baseConfig } = config;

  // Connect to the default "postgres" database to check/create the target DB.
  const adminPool = new Pool({
    host: baseConfig.host,
    port: baseConfig.port,
    user: baseConfig.user,
    password: baseConfig.password,
    database: "postgres"
  });

  const client = await adminPool.connect();
  try {
    const checkRes = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [database]
    );
    if (checkRes.rowCount === 0) {
      // eslint-disable-next-line no-console
      console.log(`Database "${database}" does not exist. Creating...`);
      await client.query(`CREATE DATABASE "${database}"`);
      // eslint-disable-next-line no-console
      console.log(`Database "${database}" created.`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("Failed to ensure database exists:", err);
  } finally {
    client.release();
    await adminPool.end();
  }
}

export async function initDatabase() {
  if (databaseUrl) {
    await ensureDatabaseExists(databaseUrl);
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id UUID PRIMARY KEY,
        customer_name TEXT NOT NULL,
        customer_email TEXT NOT NULL,
        shipping_address TEXT NOT NULL,
        total_amount NUMERIC(12, 2) NOT NULL,
        currency CHAR(3) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id SERIAL PRIMARY KEY,
        order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
        product_id VARCHAR(64) NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price NUMERIC(12, 2) NOT NULL,
        line_total NUMERIC(12, 2) NOT NULL
      );
    `);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function createOrder(input: OrderInput): Promise<OrderRecord> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const totalAmount = input.items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const orderIdRes = await client.query<{ id: string }>(
      "SELECT gen_random_uuid() as id"
    );
    const orderId = orderIdRes.rows[0]?.id;
    const orderInsert = await client.query(
      `
      INSERT INTO orders (id, customer_name, customer_email, shipping_address, total_amount, currency)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, customer_name, customer_email, shipping_address, total_amount, currency, created_at
    `,
      [
        orderId,
        input.customerName,
        input.customerEmail,
        input.shippingAddress,
        totalAmount,
        input.currency
      ]
    );
    const orderRow = orderInsert.rows[0];
    for (const item of input.items) {
      const lineTotal = item.unitPrice * item.quantity;
      await client.query(
        `
        INSERT INTO order_items (order_id, product_id, quantity, unit_price, line_total)
        VALUES ($1, $2, $3, $4, $5)
      `,
        [orderRow.id, item.productId, item.quantity, item.unitPrice, lineTotal]
      );
    }
    await client.query("COMMIT");
    const orderRecord: OrderRecord = {
      id: orderRow.id,
      customerName: orderRow.customer_name,
      customerEmail: orderRow.customer_email,
      shippingAddress: orderRow.shipping_address,
      totalAmount: Number(orderRow.total_amount),
      currency: orderRow.currency,
      items: input.items,
      createdAt: orderRow.created_at.toISOString()
    };
    return orderRecord;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getOrderById(id: string): Promise<OrderRecord | null> {
  const client = await pool.connect();
  try {
    const orderRes = await client.query(
      `
      SELECT id, customer_name, customer_email, shipping_address, total_amount, currency, created_at
      FROM orders
      WHERE id = $1
    `,
      [id]
    );
    if (orderRes.rowCount === 0) return null;
    const itemsRes = await client.query(
      `
      SELECT product_id, quantity, unit_price
      FROM order_items
      WHERE order_id = $1
    `,
      [id]
    );
    const orderRow = orderRes.rows[0];
    const items = itemsRes.rows.map((row) => ({
      productId: row.product_id,
      quantity: row.quantity,
      unitPrice: Number(row.unit_price)
    }));
    const orderRecord: OrderRecord = {
      id: orderRow.id,
      customerName: orderRow.customer_name,
      customerEmail: orderRow.customer_email,
      shippingAddress: orderRow.shipping_address,
      totalAmount: Number(orderRow.total_amount),
      currency: orderRow.currency,
      items,
      createdAt: orderRow.created_at.toISOString()
    };
    return orderRecord;
  } finally {
    client.release();
  }
}

export async function listOrders(): Promise<OrderRecord[]> {
  const client = await pool.connect();
  try {
    const ordersRes = await client.query(
      `
      SELECT id, customer_name, customer_email, shipping_address, total_amount, currency, created_at
      FROM orders
      ORDER BY created_at DESC
    `
    );

    const orders: OrderRecord[] = [];

    for (const row of ordersRes.rows) {
      const itemsRes = await client.query(
        `
        SELECT product_id, quantity, unit_price
        FROM order_items
        WHERE order_id = $1
      `,
        [row.id]
      );

      const items = itemsRes.rows.map((itemRow) => ({
        productId: itemRow.product_id,
        quantity: itemRow.quantity,
        unitPrice: Number(itemRow.unit_price)
      }));

      orders.push({
        id: row.id,
        customerName: row.customer_name,
        customerEmail: row.customer_email,
        shippingAddress: row.shipping_address,
        totalAmount: Number(row.total_amount),
        currency: row.currency,
        items,
        createdAt: row.created_at.toISOString()
      });
    }

    return orders;
  } finally {
    client.release();
  }
}

export async function updateOrder(
  id: string,
  updates: {
    customerName?: string;
    customerEmail?: string;
    shippingAddress?: string;
  }
): Promise<OrderRecord | null> {
  const client = await pool.connect();
  try {
    const fields: string[] = [];
    const values: unknown[] = [];

    if (updates.customerName !== undefined) {
      fields.push(`customer_name = $${fields.length + 1}`);
      values.push(updates.customerName);
    }
    if (updates.customerEmail !== undefined) {
      fields.push(`customer_email = $${fields.length + 1}`);
      values.push(updates.customerEmail);
    }
    if (updates.shippingAddress !== undefined) {
      fields.push(`shipping_address = $${fields.length + 1}`);
      values.push(updates.shippingAddress);
    }

    if (fields.length === 0) {
      return getOrderById(id);
    }

    values.push(id);

    const updateRes = await client.query(
      `
      UPDATE orders
      SET ${fields.join(", ")}
      WHERE id = $${values.length}
      RETURNING id, customer_name, customer_email, shipping_address, total_amount, currency, created_at
    `,
      values
    );

    if (updateRes.rowCount === 0) {
      return null;
    }

    const itemsRes = await client.query(
      `
      SELECT product_id, quantity, unit_price
      FROM order_items
      WHERE order_id = $1
    `,
      [id]
    );

    const items = itemsRes.rows.map((row) => ({
      productId: row.product_id,
      quantity: row.quantity,
      unitPrice: Number(row.unit_price)
    }));

    const row = updateRes.rows[0];

    return {
      id: row.id,
      customerName: row.customer_name,
      customerEmail: row.customer_email,
      shippingAddress: row.shipping_address,
      totalAmount: Number(row.total_amount),
      currency: row.currency,
      items,
      createdAt: row.created_at.toISOString()
    };
  } finally {
    client.release();
  }
}

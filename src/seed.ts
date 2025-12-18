import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { initDatabase, pool } from './database';
import { ProductSchema } from './models';

const SeedOrderItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().gt(0),
});

const SeedOrderSchema = z.object({
  customerName: z.string().min(1),
  customerEmail: z.string().email(),
  shippingAddress: z.string().min(5),
  items: z.array(SeedOrderItemSchema).min(1),
});

type SeedOrder = z.infer<typeof SeedOrderSchema>;

async function seed() {
  await initDatabase();
  const dataPath = path.join(process.cwd(), 'data', 'products.json');
  const raw = fs.readFileSync(dataPath, 'utf8');
  const products = ProductSchema.array().parse(JSON.parse(raw));

  const ordersPath = path.join(process.cwd(), 'data', 'orders.json');
  const ordersRaw = fs.readFileSync(ordersPath, 'utf8');
  const seedOrders = SeedOrderSchema.array().parse(JSON.parse(ordersRaw));

  const productMap = new Map(products.map((p) => [p.productId, p]));

  const client = await pool.connect();

  try {
    for (const seedOrder of seedOrders) {
      try {
        const items: { productId: string; quantity: number; unitPrice: number }[] =
          [];

        for (const item of seedOrder.items) {
          const product = productMap.get(item.productId);
          if (!product) {
            // eslint-disable-next-line no-console
            console.warn(
              `Skipping item in seed order for ${seedOrder.customerEmail} due to unknown productId: ${item.productId}`
            );
            continue;
          }
          items.push({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: product.price,
          });
        }

        if (items.length === 0) {
          // eslint-disable-next-line no-console
          console.warn(
            `Skipping entire seed order for ${seedOrder.customerEmail} because it has no valid items.`
          );
          continue;
        }

        const totalAmount = items.reduce(
          (sum, item) => sum + item.unitPrice * item.quantity,
          0
        );

        await client.query('BEGIN');

        const orderIdRes = await client.query<{ id: string }>(
          'SELECT gen_random_uuid() as id'
        );
        const orderId = orderIdRes.rows[0].id;

        await client.query(
          `
          INSERT INTO orders (id, customer_name, customer_email, shipping_address, total_amount, currency)
          VALUES ($1, $2, $3, $4, $5, $6)
        `,
          [
            orderId,
            seedOrder.customerName,
            seedOrder.customerEmail,
            seedOrder.shippingAddress,
            totalAmount,
            'USD',
          ]
        );

        for (const item of items) {
          const lineTotal = item.unitPrice * item.quantity;
          await client.query(
            `
            INSERT INTO order_items (order_id, product_id, quantity, unit_price, line_total)
            VALUES ($1, $2, $3, $4, $5)
          `,
            [orderId, item.productId, item.quantity, item.unitPrice, lineTotal]
          );
        }

        await client.query('COMMIT');
      } catch (orderErr) {
        await client.query('ROLLBACK');
        // eslint-disable-next-line no-console
        console.error(
          `Skipping seed order for ${seedOrder.customerEmail} due to error:`,
          orderErr
        );
      }
    }

    // eslint-disable-next-line no-console
    console.log('Seed completed: orders populated.');
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Seed failed', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});

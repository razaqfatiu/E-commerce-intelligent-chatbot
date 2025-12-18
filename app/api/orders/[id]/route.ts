import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrderById, updateOrder } from "../../../../src/database";

const OrderUpdateSchema = z
  .object({
    customerName: z.string().min(1).optional(),
    customerEmail: z.string().email().optional(),
    shippingAddress: z.string().min(5).optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one order field must be provided to update."
  });

export async function GET(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  const { id } = context.params;
  try {
    const order = await getOrderById(id);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (err: any) {
    // eslint-disable-next-line no-console
    console.error("GET /api/orders/[id] error", err);
    return NextResponse.json(
      { error: "Failed to fetch order." },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: { id: string } }
) {
  const { id } = context.params;
  try {
    const body = await req.json();
    const updates = OrderUpdateSchema.parse(body);

    const order = await updateOrder(id, updates);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({ order });
  } catch (err: any) {
    // eslint-disable-next-line no-console
    console.error("PUT /api/orders/[id] error", err);
    if (err?.name === "ZodError") {
      return NextResponse.json(
        { error: "Invalid order update payload", details: err.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Failed to update order." },
      { status: 500 }
    );
  }
}


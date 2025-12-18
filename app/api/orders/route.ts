import { NextRequest, NextResponse } from "next/server";
import { OrderInputSchema } from "../../../src/models";
import { createOrder, listOrders } from "../../../src/database";

export async function GET() {
  try {
    const orders = await listOrders();
    return NextResponse.json({ orders });
  } catch (err: any) {
    // eslint-disable-next-line no-console
    console.error("GET /api/orders error", err);
    return NextResponse.json(
      { error: "Failed to fetch orders." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderInput = OrderInputSchema.parse(body);
    const order = await createOrder(orderInput);
    return NextResponse.json({ order }, { status: 201 });
  } catch (err: any) {
    // eslint-disable-next-line no-console
    console.error("POST /api/orders error", err);
    if (err?.name === "ZodError") {
      return NextResponse.json(
        { error: "Invalid order payload", details: err.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Failed to create order." },
      { status: 500 }
    );
  }
}


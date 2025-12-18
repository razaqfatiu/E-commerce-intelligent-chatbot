import { tool } from "@langchain/core/tools";
import { CreateOrderToolResultSchema, OrderInputSchema } from "../models";
import { createOrder } from "../database";
import { sanitizeModelOutput, withToolErrorHandling } from "../guardrails";

const createOrderFn = async (rawInput: unknown): Promise<unknown> => {
  const input = OrderInputSchema.parse(rawInput);
  const order = await createOrder(input);
  const parsed = CreateOrderToolResultSchema.parse({
    ok: true,
    sourceAgent: "order_agent",
    order,
    message: sanitizeModelOutput(
      `Order created successfully. Order ID: ${order.id}. Customer: ${order.customerName}. Total: ${order.totalAmount} ${order.currency}.`
    ),
    orderId: order.id,
    needsHuman: false
  });
  return parsed;
};

const wrappedCreateOrderFn = withToolErrorHandling(
  createOrderFn,
  "create_order"
) as (input: unknown) => Promise<unknown>;

export const createOrderTool = tool(wrappedCreateOrderFn, {
  name: "create_order",
  description: [
    "Order Agent tool. Use this ONLY after the user has clearly confirmed they want to place an order and all required details are known.",
    "It persists a validated order to the PostgreSQL database (orders + order_items tables) with a unique order ID.",
    "Inputs (validated by Zod):",
    "- `customerName`, `customerEmail`, `shippingAddress`.",
    "- `items`: array of { productId, quantity (>0), unitPrice (>0) }.",
    "- `currency`: 3-letter currency code (default USD).",
    "Behavior:",
    '- Do not call this tool to "check" or "simulate" an order; it will create a real record.',
    "- Extract all fields from the conversation history; do not re-ask the user if the information is already present.",
    "- If any critical information is missing or ambiguous, ask the user clarifying questions BEFORE calling this tool."
  ].join(" "),
  schema: OrderInputSchema as any
});

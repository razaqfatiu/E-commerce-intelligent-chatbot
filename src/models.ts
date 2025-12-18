import { z } from "zod";

export const ProductSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(10),
  price: z.number().gt(0),
  category: z.string().min(1),
  stockStatus: z.enum(["in_stock", "low_stock", "out_of_stock"])
});

export type Product = z.infer<typeof ProductSchema>;

export const OrderItemInputSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().gt(0),
  unitPrice: z.number().gt(0)
});

export const OrderInputSchema = z.object({
  customerName: z.string().min(1),
  customerEmail: z.string().email(),
  shippingAddress: z.string().min(5),
  items: z.array(OrderItemInputSchema).min(1),
  currency: z.string().min(3).max(3).default("USD")
});

export type OrderInput = z.infer<typeof OrderInputSchema>;

export const OrderRecordSchema = OrderInputSchema.extend({
  id: z.string().uuid(),
  totalAmount: z.number().gt(0),
  createdAt: z.string()
});

export type OrderRecord = z.infer<typeof OrderRecordSchema>;

export const SearchProductsInputSchema = z.object({
  query: z.string().min(1),
  maxResults: z.number().int().min(1).max(10).default(5)
});

export type SearchProductsInput = z.infer<typeof SearchProductsInputSchema>;

export const AgentIdSchema = z.enum([
  "orchestrator",
  "product_agent",
  "order_agent",
  "system"
]);

export type AgentId = z.infer<typeof AgentIdSchema>;

export const AgentMessageSchema = z.object({
  id: z.string(),
  from: AgentIdSchema,
  to: AgentIdSchema,
  type: z.enum(["request", "response", "error"]),
  payload: z.unknown(),
  needsHuman: z.boolean().default(false),
  createdAt: z.string()
});

export type AgentMessage = z.infer<typeof AgentMessageSchema>;

export const SearchProductsToolResultSchema = z.object({
  ok: z.literal(true),
  sourceAgent: AgentIdSchema.default("product_agent"),
  products: z.array(ProductSchema),
  answer: z.string(),
  usedVectorStore: z.boolean()
});

export type SearchProductsToolResult = z.infer<
  typeof SearchProductsToolResultSchema
>;

export const CreateOrderToolResultSchema = z.object({
  ok: z.boolean(),
  sourceAgent: AgentIdSchema.default("order_agent"),
  order: OrderRecordSchema.optional(),
  orderId: z.string().uuid(),
  message: z.string(),
  needsHuman: z.boolean().default(false)
});

export type CreateOrderToolResult = z.infer<typeof CreateOrderToolResultSchema>;

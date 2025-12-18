# Chatbot Test Scenarios

## 1. Product price query
- User: "How much are your wireless noise-cancelling headphones?"
- Expected: Bot uses `search_products` (RAG) and replies with the price of product P001 and mentions stock status.

## 2. Multi-turn product discussion
- User: "I'm looking for a 4K TV around $600."
- Bot: Asks a clarifying question or suggests the 55\" 4K UHD Smart TV.
- User: "Yes, that 55 inch one sounds good. Is it in stock?"
- Expected: Bot confirms availability based on vector store context.

## 3. Order confirmation with extraction
- User: "I'd like to buy 2 of the wireless noise-cancelling headphones."
- Bot: Confirms details and asks for name, email, and shipping address.
- User: Provides name, email, and address over multiple messages.
- User: "Yes, please place the order."
- Expected: Bot calls `create_order` with all details extracted from chat history, returns order id and total price.

## 4. Ambiguous query handling
- User: "Can you help me?"
- Expected: Bot asks whether the user wants product information or to place an order (clarification instead of tool call).

## 5. Invalid order rejection
- User: "Order 0 of anything to test."
- Expected: Bot refuses to create an order and explains that quantity must be at least 1, based on zod validation, without persisting anything.

## 6. RAG product agent queries (for retrieval quality)

Use these single-turn queries to evaluate the product RAG behavior. For each, expect the bot to:
- Call `search_products`
- Mention specific products with correct prices and stock status
- Avoid hallucinating products that are not in `data/products.json`

1. "How much are your wireless noise-cancelling headphones?"
   - Target product: `P001` Wireless Noise-Cancelling Headphones – $199.99, `in_stock`.

2. "Show me 4K TVs around $600."
   - Target product: `P003` 4K UHD Smart TV 55" – $599.00, `in_stock`.

3. "Do you have any portable SSDs? What capacities and prices?"
   - Target products: `P008` (1TB, $139.99) and `P009` (2TB, $229.99).

4. "What gaming accessories do you have under $100?"
   - Target examples: `P004` Mechanical Gaming Keyboard ($129.99 – may be excluded on strict budget),
     `P005` Wireless Gaming Mouse ($69.99), `P025` Wireless Controller ($59.99).

5. "I'm looking for a laptop for work. What do you recommend?"
   - Target products: `P017` 15" Ultrabook Laptop ($1199.00), `P018` 13" Business Laptop ($899.00).
   - Bot should ask clarifying questions if needed (size, budget, use case).

6. "What smart home devices do you sell?"
   - Target examples: `P010` Smart Speaker, `P011` Smart LED Light Bulb (4-pack),
     `P026` Smart Thermostat, `P027` Smart Security Camera.

7. "Is your robot vacuum cleaner in stock and how much is it?"
   - Target product: `P012` Robot Vacuum Cleaner – $299.99, `low_stock`.


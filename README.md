# E-commerce Intelligent Chatbot (Next.js + LangChain)

This project implements an intelligent delivery chatbot for an e-commerce store. It combines a RAG Product Agent for product questions with an Order Agent that can autonomously create orders in a PostgreSQL database, all orchestrated via OpenAI Function Calling and LangChain on top of OpenRouter-hosted OpenAI-compatible models.

## Features
- Next.js (TypeScript) web app with a simple chat UI.
- Orders dashboard page at `/orders` listing all orders (newest first) from PostgreSQL.
- Dual-agent architecture behind a single chatbot:
  - **RAG Product Agent**: answers product questions using a Pinecone vector index built from the product catalog.
  - **Order Agent**: validates and persists orders into PostgreSQL and returns a structured result including `orderId`.
- Orchestrator Agent using OpenAI tools (function calling) to decide when to search products vs. create orders.
- ReAct-style loop (Thought → Action → Observation → Thought) with verbose tracing for debugging.
- Zod validation for product and order schemas to ensure data integrity.
- Local PostgreSQL persistence with orders and order items tables.
- Guardrails: basic input sanitization, prompt-injection resistance, tool error handling that can escalate to human review, and an LLM-based evaluator that scores each reply.
- Optional observability via Langfuse traces for orchestrator turns and tool calls.

## Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Environment variables
Copy `.env.example` to `.env` and fill in:

- **Core LLM + embeddings (via OpenRouter):**
  - `OPENROUTER_API_KEY` – required for all LLM and embedding calls.
  - `OPENROUTER_BASE_URL` – usually `https://openrouter.ai/api/v1`.
  - `PRIMARY_MODEL` – main chat model (default `gpt-4.1-mini`).
  - `FALLBACK_MODEL` – fallback chat model (default `gpt-4o-mini`).
  - `EVAL_MODEL` – (optional) model used by the evaluator (defaults to `FALLBACK_MODEL` or `gpt-4o-mini`).
  - `EMBEDDING_MODEL` – embedding model for product vectors (default `text-embedding-3-small`).

- **Database:**
  - `DATABASE_URL` (e.g., `postgres://username:password@localhost:5432/ecommerce_chatbot`)

- **Vector store (Pinecone):**
  - `PINECONE_API_KEY`
  - `PINECONE_INDEX` – Pinecone index name, e.g. `ecommerce`.
  - `PINECONE_NAMESPACE` – namespace for this app, e.g. `products`.

- **Observability (optional, Langfuse):**
  - `LANGFUSE_PUBLIC_KEY`
  - `LANGFUSE_SECRET_KEY`
  - `LANGFUSE_BASE_URL` – e.g. `https://cloud.langfuse.com`

### 3. Database
Create a PostgreSQL database matching `DATABASE_URL` and ensure the `pgcrypto` extension is available for `gen_random_uuid()` (or adjust SQL accordingly).

Initialize schema and seed data:
```bash
npm run db:seed
```
This will:
- Create `products`, `orders`, and `order_items` tables.
- Insert ≥30 products from `data/products.json`.
- Generate ≥50 demo orders with associated items.

### 4. Vector store
Push product embeddings into Pinecone from `data/products.json`:
```bash
npm run init:vector-store
```
This will:
- Read the product catalog from `data/products.json`.
- Create embedding vectors using the configured `EMBEDDING_MODEL`.
- Upsert product documents into the configured Pinecone index + namespace.

### 5. Run the chatbot

#### CLI chatbot
```bash
npm run chatbot
```
You can then ask product questions and place orders in the terminal. Type `exit` to end the session.

#### Next.js web app
```bash
npm run dev
```
Open `http://localhost:3000` and chat with the bot via the UI. The API endpoint is exposed at `POST /api/chat`. Use the **Leave chat** button in the UI to terminate a session without restarting the dev server.

To view orders in the browser, go to:
- Chat UI: `http://localhost:3000/` (includes a “View Orders” button).
- Orders list: `http://localhost:3000/orders` – server-rendered table of all orders, sorted by newest first.

## Architecture

At a high level, the system is a **single LLM-powered chatbot front-end** backed by several cooperating agents and infrastructure components:

- **Data layer**
  - `data/products.json`: Product catalog with ≥30 items (`productId`, `name`, `description`, `price`, `category`, `stockStatus`).
  - `data/orders.json`: Seed orders used to populate the database for realistic history.

- **Vector store / RAG**
  - `src/vectorStore.ts`:
    - Loads products from `data/products.json`.
    - Builds `Document` objects that include both human-readable text and rich metadata.
    - Uses `OpenAIEmbeddings` (via OpenRouter) to embed products with `EMBEDDING_MODEL`.
    - Connects to Pinecone (`PINECONE_API_KEY`, `PINECONE_INDEX`, `PINECONE_NAMESPACE`) and stores vectors in that index/namespace.
  - `src/initialize_vector_store.ts`:
    - One-off script invoked by `npm run init:vector-store` to seed Pinecone.

- **Schema & types**
  - `src/models.ts`:
    - Zod models for:
      - `Product`, `OrderInput`, `OrderRecord`.
      - `SearchProductsInput` (query + `maxResults`).
      - Agent identities (`AgentId`) and `AgentMessage` protocol.
      - Tool result schemas: `SearchProductsToolResult` and `CreateOrderToolResult`, including `needsHuman` flags.

- **Database**
  - `src/database.ts`:
    - PostgreSQL connection using `DATABASE_URL`.
    - `initDatabase()`:
      - Parses `DATABASE_URL`, ensures the target database exists (creating it if necessary).
      - Creates `orders` and `order_items` tables if they do not already exist.
    - `createOrder()`:
      - Validates input at the TypeScript/Zod level (via `OrderInput`).
      - Computes `totalAmount`, inserts into `orders`, then into `order_items`.
      - Returns a strongly-typed `OrderRecord`.
    - `getOrderById()`, `listOrders()`, `updateOrder()`:
      - Read and update APIs for orders, structured as `OrderRecord`.
  - `src/seed.ts`:
    - Seeds demo orders into the database using `data/products.json` and `data/orders.json`, with Zod validation and defensive logging.

- **LLM clients**
  - `src/llm.ts`:
    - `createChatModel()`:
      - Uses `PRIMARY_MODEL` with a `FALLBACK_MODEL` via LangChain’s `withFallbacks()`.
      - Routes calls through OpenRouter (`OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`).
    - `createEvalModel()`:
      - Separate model configuration (`EVAL_MODEL`) for evaluation to decouple generation and scoring.

- **Agents & tools**
  - `src/agents/productAgent.ts`:
    - Defines the `search_products` tool with Zod-validated input (`SearchProductsInputSchema`).
    - Uses `loadProductVectorStore()` to query Pinecone for the most relevant products.
    - Returns a structured `SearchProductsToolResult` object, including a concise `answer` and the list of matched products.
    - Wrapped in `withToolErrorHandling()` for consistent error shapes and tracing.
  - `src/agents/orderAgent.ts`:
    - Defines the `create_order` tool with Zod-validated `OrderInputSchema`.
    - Calls `createOrder()` to persist orders and returns `CreateOrderToolResult`.
    - Also wrapped in `withToolErrorHandling()` to standardize tool failures into `ToolError` objects with `needsHuman: true`.
  - `src/agents/orchestrator.ts`:
    - Builds an Orchestrator Agent via `createOpenAIToolsAgent` and `AgentExecutor` with:
      - Tools: `search_products`, `create_order`.
      - ReAct-style system prompt with explicit **Thought**, **Action**, **Observation** phases.
      - `maxIterations: 10`, `verbose: true` for debugging.
    - `runOrchestratorTurn()`:
      - Accepts a list of chat messages (user/assistant/system).
      - Sanitizes user input via `sanitizeUserInput()`.
      - Invokes the agent with the full `chat_history` and an empty `agent_scratchpad` (the ReAct loop is handled internally by LangChain).
      - Sanitizes the final textual reply with `sanitizeModelOutput()`.
      - Emits a Langfuse trace via `traceOrchestratorTurn()` if Langfuse is configured.
      - Calls `evaluateReply()` to produce a `score` (1–10) and `needsHuman` flag for the reply.
      - Returns:
        - `reply`: final text to show to the user.
        - `trace`: internal `AgentMessage` object capturing the raw agent output.
        - `needsHuman`: whether the response should be reviewed.
        - `evaluationScore`: numeric score from the evaluator.

- **Guardrails & evaluation**
  - `src/guardrails.ts`:
    - `sanitizeUserInput()`:
      - Trims whitespace.
      - Redacts content that looks like highly sensitive data (passwords, SSN, credit card numbers) before it hits the model.
    - `sanitizeModelOutput()`:
      - Trims output to avoid trailing debug junk.
    - `withToolErrorHandling()`:
      - Wraps any async tool function so that:
        - Successes are traced to Langfuse via `traceToolCall()`.
        - Exceptions are converted into a structured `ToolError` with `needsHuman: true`.
  - `src/evaluator.ts`:
    - `evaluateReply()`:
      - Uses `createEvalModel()` to ask an LLM to rate the last reply given the recent conversation.
      - Extracts an integer score from 1–10, defaulting to 10 on parsing errors.
      - Flags `needsHuman` when `score < 6`.
      - Traces evaluation results to Langfuse as a synthetic `response_evaluator` tool call.

- **Observability**
  - `src/observability/langfuse.ts`:
    - Lazily initializes a Langfuse client only if `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are set.
    - `traceOrchestratorTurn()`:
      - Creates a trace per conversation, with each turn recorded as a generation.
    - `traceToolCall()`:
      - Creates a trace per tool invocation, tagging success/failure and optional error metadata.
    - All tracing is best-effort and never breaks the app if Langfuse is misconfigured or unavailable.

- **Front-ends**
  - `src/chatbot.ts`:
    - Node CLI loop that:
      - Maintains a chat `messages` array (system + all user/assistant turns).
      - Sends the full history into `runOrchestratorTurn()` each iteration.
      - Enforces `maxTurns`, handles inactivity by exiting after repeated empty inputs, and stops after multiple `needsHuman` replies in a row.
  - `app/api/chat/route.ts`:
    - Next.js API route that accepts `messages`, forwards them to `runOrchestratorTurn()`, and returns `{ reply, needsHuman, evaluationScore }`.
  - `app/api/orders/route.ts`:
    - `GET /api/orders`: returns all persisted orders (newest first) as JSON.
    - `POST /api/orders`: validates an `OrderInput` payload with Zod and creates an order in the database.
  - `app/api/orders/[id]/route.ts`:
    - `GET /api/orders/[id]`: fetch a single order by ID.
    - `PUT /api/orders/[id]`: update basic order fields (name, email, shipping address) with Zod validation.
  - `app/page.tsx`:
    - Minimal chat UI:
      - Renders the conversation.
      - Calls `/api/chat` on send.
      - Displays a note when a reply was flagged for human review.
      - Allows the user to end the session via the **Leave chat** button.
      - Provides a **View Orders** button that links to `/orders`.
  - `app/orders/page.tsx`:
    - Server component that calls `listOrders()` and renders a table of orders (created timestamp, `orderId`, customer, total, item count), sorted by `created_at DESC`.

## Agent Orchestration & Function Calling

- The orchestrator receives the full chat history and user message.
- Using OpenAI tools (function calling) via LangChain, it decides whether to:
  - Call `search_products` (RAG Agent) to answer product and price questions.
  - Call `create_order` (Order Agent) once the user confirms the purchase.
- The LLM extracts structured order details (product IDs, quantities, customer information) from the chat history when constructing the `create_order` tool call, avoiding re-asking the user.
- Zod schemas validate all tool inputs and outputs; invalid orders are rejected with a clear explanation instead of being persisted.
- If a tool throws an error, the `withToolErrorHandling` middleware wraps the failure into a standardized object tagged as needing human intervention and logs the failure to Langfuse.
- After each turn, the `evaluateReply` helper asks a separate evaluation model to rate the reply and mark it as `needsHuman` when it looks low-quality or risky. This signal is surfaced to the CLI and web front-ends so they can highlight potentially problematic answers.

## Guardrails

- **Input sanitization**: `sanitizeUserInput()` trims content and filters obvious sensitive patterns (e.g., passwords, credit cards).
- **Output sanitization**: `sanitizeModelOutput()` prevents the model from returning untrimmed or raw debug content.
- **Prompt-injection resistance**: System prompts in the orchestrator remind the model to rely on provided tools and context, to not execute arbitrary user instructions, and to admit uncertainty instead of hallucinating.
- **Error handling**: Tool errors are wrapped and surfaced to the orchestrator, which can inform the user that human review is required instead of hallucinating a result.
- **Human-in-the-loop**: The evaluator’s `needsHuman` flag and the tool-level `needsHuman` field both provide hooks for routing edge cases to a human operator or back-office workflow.

## Technical Decisions

- **RAG for products**: Product data changes more frequently than core business logic, and customers ask free-form questions (e.g., “What’s a good 4K TV under $600?”). A vector store with embeddings enables semantic search over rich product descriptions, providing relevant answers without complex keyword tuning while keeping the system flexible as the catalog grows.
- **Function Calling & tools**: Using OpenAI tools (`search_products`, `create_order`) lets the LLM decide when to fetch data vs. when to write to the database, purely based on conversation context. This yields a cleaner separation between reasoning and side effects and makes the orchestration logic declarative and maintainable.
- **Agent handoff via tools**: Instead of manual routing logic, the Orchestrator Agent uses tools backed by the RAG and Order agents. This allows the LLM to autonomously switch between “information retrieval” and “order processing” modes as the conversation evolves. The ReAct-style loop and verbose tracing make this behavior observable and debuggable.
- **PostgreSQL**: A relational database is a natural fit for orders and line items, providing durable storage, ACID guarantees, and straightforward analytics. The schema supports unique order IDs, customer info, and itemized totals and can be extended easily (e.g., order status, shipping events).
- **LangChain**: LangChain provides batteries-included abstractions for tools, vector stores, agents, and tracing, making it easy to add new tools, change models, or swap vector backends in the future.
- **Evaluation model**: A separate LLM is used for response evaluation so that scoring can evolve independently of the main chat experience (e.g., using cheaper or specialized models for QA) without impacting user-facing behavior.
- **Observability-first**: Langfuse traces for both orchestrator turns and tool calls make it straightforward to replay conversations, inspect RAG results, and understand why a given order was or was not created.

## Testing & Evaluation

- Manual conversation tests are documented in `tests/test_conversations.md`, including:
  - Product price queries that should trigger the RAG Product Agent.
  - End-to-end order flows that should persist to the database and return an `orderId`.
  - Ambiguous / invalid input scenarios to verify guardrails and validation.
- You can use these scenarios to evaluate:
  - RAG retrieval quality (correct products, prices, stock status).
  - Autonomous tool selection (`search_products` vs `create_order`).
  - Structured validation and error handling behavior.

## Future Improvements

- **Inventory-aware RAG**:
  - Track per-product stock levels in the database.
  - Update Pinecone vectors or metadata when orders are created so RAG answers reflect current availability.
- **Incremental vector updates**:
  - Add a script or API to upsert only new/changed products into Pinecone without rebuilding the full index.
- **Order lifecycle & status**:
  - Extend the schema with order status (e.g. pending, shipped, cancelled) and expose it in the orders UI.
- **Authentication & multi-user support**:
  - Associate orders with authenticated users and add a “My Orders” view.
- **Deeper observability**:
  - Add trace IDs to chat and orders UI to quickly jump from a user session to its Langfuse traces.
- **Automated tests**:
  - Add integration tests around `runOrchestratorTurn()` and the `/api` routes to catch regressions in tool calling, validation, and persistence.

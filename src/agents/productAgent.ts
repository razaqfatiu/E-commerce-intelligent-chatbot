import { tool } from '@langchain/core/tools';
import { loadProductVectorStore } from '../vectorStore';
import {
  SearchProductsInputSchema,
  SearchProductsToolResultSchema,
} from '../models';
import {
  sanitizeUserInput,
  withToolErrorHandling,
} from '../guardrails';

async function searchProductsFn(rawInput: unknown): Promise<unknown> {
  const input = SearchProductsInputSchema.parse(rawInput);
  const safeQuery = sanitizeUserInput(input.query);
  const store = await loadProductVectorStore();
  const results = await store.similaritySearch(safeQuery, input.maxResults);

  const parsed = SearchProductsToolResultSchema.parse({
    ok: true,
    sourceAgent: 'product_agent',
    products: results.map((doc) => ({
      productId: String(doc.metadata.productId),
      name: String(doc.metadata.name),
      description: String(doc.pageContent),
      price: Number(doc.metadata.price),
      category: String(doc.metadata.category),
      stockStatus: String(doc.metadata.stockStatus),
    })),
    answer: `Found ${results.length} matching products for query "${safeQuery}".`,
    usedVectorStore: true,
  });

  return parsed;
}

const wrappedSearchProductsFn = withToolErrorHandling(
  searchProductsFn,
  'search_products'
) as (input: unknown) => Promise<unknown>;

export const searchProductsTool = tool(wrappedSearchProductsFn, {
  name: 'search_products',
  description: [
    'Product Agent tool. Use this to search the product catalog when the user asks about products, prices, categories, availability, or to choose between options.',
    'It performs semantic search over ~150 products stored in a Pinecone vector database, each with productId, name, description, price, category, and stockStatus.',
    'Inputs:',
    '- `query`: the user question or a concise search query you derive from the conversation.',
    '- `maxResults`: how many products to retrieve (1–10).',
    'Behavior:',
    '- Do not fabricate products; only return items that exist in the catalog.',
    '- Use this tool for retrieval only; you (the Orchestrator) are responsible for turning the structured results into a user-facing answer.',
    '- If nothing relevant is found, it is acceptable for `products` to be an empty list.',
  ].join(' '),
  schema: SearchProductsInputSchema as any,
});

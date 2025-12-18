import fs from "fs";
import path from "path";
import { Pinecone } from "@pinecone-database/pinecone";
import { PineconeStore } from "@langchain/community/vectorstores/pinecone";
import { OpenAIEmbeddings } from "@langchain/openai";
import { Document } from "@langchain/core/documents";
import { ProductSchema, Product } from "./models";

function resolveEmbeddingApiKey(): string | undefined {
  return process.env.OPENROUTER_API_KEY;
}

function resolveEmbeddingBaseUrl(): string | undefined {
  return process.env.OPENROUTER_BASE_URL || undefined;
}

function createEmbeddings() {
  const apiKey = resolveEmbeddingApiKey();
  if (!apiKey) {
    // eslint-disable-next-line no-console
    console.warn(
      "No API key found. Set OPENROUTER_API_KEY to enable embedding calls."
    );
  }

  const baseUrl = resolveEmbeddingBaseUrl();

  const fields = {
    model: process.env.EMBEDDING_MODEL || "text-embedding-3-small",
    dimensions: 1024,
    apiKey
  };

  if (baseUrl) {
    return new OpenAIEmbeddings(fields, {
      basePath: baseUrl
    });
  }

  return new OpenAIEmbeddings(fields);
}

function createPineconeIndex() {
  const apiKey = process.env.PINECONE_API_KEY;
  const indexName = process.env.PINECONE_INDEX;
  if (!apiKey || !indexName) {
    throw new Error(
      "PINECONE_API_KEY and PINECONE_INDEX must be set to use the Pinecone vector store."
    );
  }

  const client = new Pinecone({ apiKey });
  const index = client.index(indexName);
  return index;
}

export async function initializeProductVectorStore() {
  const dataPath = path.join(process.cwd(), "data", "products.json");
  const raw = fs.readFileSync(dataPath, "utf8");
  const products = ProductSchema.array().parse(JSON.parse(raw));

  const docs: Document[] = products.map((product: Product) => {
    const content = `${product.name}\nCategory: ${product.category}\nPrice: $${product.price}\nStock: ${product.stockStatus}\nDescription: ${product.description}`;
    return new Document({
      pageContent: content,
      metadata: {
        productId: product.productId,
        name: product.name,
        price: product.price,
        category: product.category,
        stockStatus: product.stockStatus
      }
    });
  });

  const embeddings = createEmbeddings();
  const pineconeIndex = createPineconeIndex();

  const store = await PineconeStore.fromDocuments(docs, embeddings, {
    pineconeIndex,
    namespace: process.env.PINECONE_NAMESPACE || "products",
    textKey: "text"
  });

  return { store, products };
}

export async function loadProductVectorStore() {
  const embeddings = createEmbeddings();
  const pineconeIndex = createPineconeIndex();

  const store = await PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
    namespace: process.env.PINECONE_NAMESPACE || "products",
    textKey: "text"
  });

  return store;
}

import { initializeProductVectorStore } from "./vectorStore";

async function main() {
  const { products } = await initializeProductVectorStore();
  // eslint-disable-next-line no-console
  console.log(
    `Vector store initialized in Pinecone with ${products.length} products.`
  );
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Failed to initialize vector store", err);
  process.exit(1);
});


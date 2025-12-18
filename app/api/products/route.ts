import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { ProductSchema } from "../../../src/models";

function loadProductsFromFile() {
  const dataPath = path.join(process.cwd(), "data", "products.json");
  const raw = fs.readFileSync(dataPath, "utf8");
  return ProductSchema.array().parse(JSON.parse(raw));
}

export async function GET() {
  try {
    const products = loadProductsFromFile();
    return NextResponse.json({ products });
  } catch (err: any) {
    // eslint-disable-next-line no-console
    console.error("GET /api/products error", err);
    return NextResponse.json(
      { error: "Failed to fetch products." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  // For this demo, products are managed via static JSON and the vector store.
  // Creating products via API is not supported.
  return NextResponse.json(
    { error: "Product creation via API is not supported in this demo." },
    { status: 405 }
  );
}

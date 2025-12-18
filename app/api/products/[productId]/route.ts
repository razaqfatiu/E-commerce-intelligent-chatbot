import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { ProductSchema } from "../../../../src/models";

function loadProductsFromFile() {
  const dataPath = path.join(process.cwd(), "data", "products.json");
  const raw = fs.readFileSync(dataPath, "utf8");
  return ProductSchema.array().parse(JSON.parse(raw));
}

export async function GET(
  _req: NextRequest,
  context: { params: { productId: string } }
) {
  const { productId } = context.params;
  try {
    const products = loadProductsFromFile();
    const product = products.find((p) => p.productId === productId);
    if (!product) {
      return NextResponse.json(
        { error: "Product not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({ product });
  } catch (err: any) {
    // eslint-disable-next-line no-console
    console.error("GET /api/products/[productId] error", err);
    return NextResponse.json(
      { error: "Failed to fetch product." },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: { productId: string } }
) {
  req; // unused
  context; // unused
  // For this demo, products are managed via static JSON and the vector store.
  // Updating products via API is not supported.
  return NextResponse.json(
    { error: "Product update via API is not supported in this demo." },
    { status: 405 }
  );
}

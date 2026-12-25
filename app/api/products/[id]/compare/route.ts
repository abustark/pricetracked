import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import {
  addCompareLink,
  loadCompareLinks,
  refreshCompareLinksForProduct
} from "@/lib/compare";
import { getDb } from "@/lib/db";
import { sanitizeErrorMessage } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getViewer } from "@/lib/viewer";
import type { ProductDocument } from "@/lib/types";

type Params = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  }
  const viewer = await getViewer();
  if (!viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const db = await getDb();
  const product = await db
    .collection<ProductDocument>("products")
    .findOne({ _id: new ObjectId(id), userId: viewer.userId });
  if (!product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  const links = await loadCompareLinks(new ObjectId(id), viewer.userId);
  return NextResponse.json({ links });
}

export async function POST(request: Request, { params }: Params) {
  const limited = enforceRateLimit(request, "compare");
  if (limited) return limited;

  const { id } = await params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  }
  const viewer = await getViewer();
  if (!viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: { url?: unknown; refresh?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const productId = new ObjectId(id);
  const db = await getDb();
  const product = await db
    .collection<ProductDocument>("products")
    .findOne({ _id: productId, userId: viewer.userId });
  if (!product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  try {
    if (body.refresh === true) {
      const links = await refreshCompareLinksForProduct(productId, viewer.userId);
      return NextResponse.json({ ok: true, links });
    }
    if (typeof body.url !== "string" || !body.url.trim()) {
      return NextResponse.json({ error: "Paste another store's product link." }, { status: 400 });
    }
    const link = await addCompareLink({
      productId,
      userId: viewer.userId,
      inputUrl: body.url
    });
    const links = await loadCompareLinks(productId, viewer.userId);
    return NextResponse.json({ ok: true, link, links });
  } catch (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Could not add this compare link. Please try again.") },
      { status: 400 }
    );
  }
}

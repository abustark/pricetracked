import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { deleteAlertEventsForProduct } from "@/lib/alerts";
import { calculatePriceStats } from "@/lib/analytics";
import { removeCompareLinksForProduct } from "@/lib/compare";
import { getDb } from "@/lib/db";
import { getFullRangeSummary, getLatestSamples } from "@/lib/history";
import { ensureUserEmail } from "@/lib/preferences";
import { getViewer } from "@/lib/viewer";
import type { PriceSampleDocument, ProductDocument } from "@/lib/types";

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
  const productId = new ObjectId(id);
  const product = await db.collection<ProductDocument>("products").findOne({
    _id: productId,
    userId: viewer.userId
  });

  if (!product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  const [samples, fullRange] = await Promise.all([
    getLatestSamples(productId),
    getFullRangeSummary(productId)
  ]);

  return NextResponse.json({
    product: {
      ...product,
      _id: product._id?.toString()
    },
    samples: samples.map((sample) => ({
      ...sample,
      _id: sample._id?.toString(),
      productId: sample.productId.toString()
    })),
    stats: {
      ...calculatePriceStats(samples, product.mrp),
      fullRange: {
        sampleCount: fullRange.sampleCount,
        highest: fullRange.highest
          ? { price: fullRange.highest.price, capturedAt: fullRange.highest.capturedAt.toISOString() }
          : undefined,
        lowest: fullRange.lowest
          ? { price: fullRange.lowest.price, capturedAt: fullRange.lowest.capturedAt.toISOString() }
          : undefined
      }
    }
  });
}

export async function PATCH(request: Request, { params }: Params) {
  const { id } = await params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  }
  const viewer = await getViewer();
  if (!viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const db = await getDb();
  const productId = new ObjectId(id);
  if (viewer.signedIn) {
    await ensureUserEmail(viewer.userId, viewer.session?.user?.email);
  }
  const product = await db.collection<ProductDocument>("products").findOne({
    _id: productId,
    userId: viewer.userId
  });

  if (!product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  let body: {
    targetPrice?: number | null;
    targetAlertEnabled?: boolean;
    active?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const updateFields: Partial<ProductDocument> = {
    updatedAt: new Date()
  };
  const unsetFields: Partial<Record<keyof ProductDocument, "" | true | 1>> = {};

  if (body.targetPrice === null || (typeof body.targetPrice === "number" && body.targetPrice <= 0)) {
    unsetFields.targetPrice = "";
    unsetFields.targetPriceReached = "";
    unsetFields.targetAlertEnabled = "";
    // Clearing the target makes the product eligible for automatic low-price
    // alerts again; reset the hysteresis state so the next low observation is
    // evaluated fresh.
    unsetFields.autoLowAlertReached = "";
  } else if (typeof body.targetPrice === "number" && body.targetPrice > 0) {
    updateFields.targetPrice = Math.round(body.targetPrice);
    updateFields.targetPriceReached =
      product.lastPrice != null ? product.lastPrice <= updateFields.targetPrice : false;
    updateFields.targetAlertEnabled = true;
  }

  if (typeof body.targetAlertEnabled === "boolean") {
    updateFields.targetAlertEnabled = body.targetAlertEnabled;
  }

  if (typeof body.active === "boolean") {
    updateFields.active = body.active;
  }

  const updateOperation: {
    $set?: Partial<ProductDocument>;
    $unset?: Partial<Record<keyof ProductDocument, "" | true | 1>>;
  } = {};
  if (Object.keys(updateFields).length > 0) {
    updateOperation.$set = updateFields;
  }
  if (Object.keys(unsetFields).length > 0) {
    updateOperation.$unset = unsetFields;
  }

  await db.collection<ProductDocument>("products").updateOne({ _id: productId }, updateOperation);

  const updatedProduct = await db.collection<ProductDocument>("products").findOne({ _id: productId });

  return NextResponse.json({
    ok: true,
    product: updatedProduct ? { ...updatedProduct, _id: updatedProduct._id?.toString() } : null
  });
}

export async function DELETE(_request: Request, { params }: Params) {
  const { id } = await params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  }
  const viewer = await getViewer();
  if (!viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const db = await getDb();
  const productId = new ObjectId(id);

  const deleted = await db.collection<ProductDocument>("products").deleteOne({
    _id: productId,
    userId: viewer.userId
  });

  if (deleted.deletedCount === 0) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  await db.collection<PriceSampleDocument>("price_samples").deleteMany({ productId });
  await deleteAlertEventsForProduct(productId);
  await removeCompareLinksForProduct(productId);
  await db.collection("price_events").deleteMany({ productId }).catch(() => undefined);

  return NextResponse.json({ ok: true });
}


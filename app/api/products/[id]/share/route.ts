import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { createShareToken, revokeShareToken } from "@/lib/share";
import { getViewer } from "@/lib/viewer";

type Params = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  }
  const viewer = await getViewer();
  if (!viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let rotate = false;
  try {
    const body = (await request.json()) as { rotate?: unknown } | null;
    rotate = body?.rotate === true;
  } catch {
    rotate = false;
  }

  const token = await createShareToken(new ObjectId(id), viewer.userId, { rotate });
  if (!token) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  const origin = new URL(request.url).origin;
  return NextResponse.json({
    ok: true,
    token,
    url: `${origin}/share/${token}`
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

  const revoked = await revokeShareToken(new ObjectId(id), viewer.userId);
  if (!revoked) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { removeCompareLink } from "@/lib/compare";
import { getViewer } from "@/lib/viewer";

type Params = {
  params: Promise<{ id: string; compareId: string }>;
};

export async function DELETE(_request: Request, { params }: Params) {
  const { id, compareId } = await params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid product id." }, { status: 400 });
  }
  const viewer = await getViewer();
  if (!viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const removed = await removeCompareLink({
    productId: new ObjectId(id),
    userId: viewer.userId,
    compareId
  });
  if (!removed) {
    return NextResponse.json({ error: "Compare link not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

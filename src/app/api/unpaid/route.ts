import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getUnpaidOverview } from "@/lib/services/billing";

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const data = await getUnpaidOverview();
  return NextResponse.json(data);
}

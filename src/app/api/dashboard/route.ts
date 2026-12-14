import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getDashboardData } from "@/lib/services/billing";

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") || undefined;
  const year = searchParams.get("year") || undefined;

  const data = await getDashboardData({ month, year });
  return NextResponse.json(data);
}

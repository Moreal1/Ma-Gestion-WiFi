import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { readDatabase } from "@/lib/db/store";
import { buildPaymentReceiptPdf } from "@/lib/reports/exports";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const db = await readDatabase();
  const payment = db.payments.find((p) => p.id === id);
  if (!payment) {
    return NextResponse.json({ error: "Paiement introuvable." }, { status: 404 });
  }

  const subscriber = db.subscribers.find((s) => s.id === payment.subscriber_id);
  if (!subscriber) {
    return NextResponse.json({ error: "Abonné introuvable." }, { status: 404 });
  }

  const allocations = db.payment_allocations
    .filter((a) => a.payment_id === payment.id)
    .map((allocation) => {
      const invoice = db.monthly_invoices.find((i) => i.id === allocation.invoice_id);
      return invoice ? { allocation, invoice } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const totalSubscriberRemainingXof = db.monthly_invoices
    .filter((i) => i.subscriber_id === subscriber.id && i.status !== "not_applicable")
    .reduce((s, i) => s + i.balance_xof, 0);

  const pdfBuffer = buildPaymentReceiptPdf({
    payment,
    subscriber,
    allocations,
    totalSubscriberRemainingXof,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Recu_${payment.receipt_number}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

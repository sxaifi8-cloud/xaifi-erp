import { createClient } from "@/lib/supabase/client";

export async function triggerWhatsAppAlert(
  payload:
    | {
        action: "sale_receipt";
        customer_phone?: string | null;
        customer_name: string;
        invoice_no: string;
        total: number;
        paid_amount: number;
        operator_name: string;
      }
    | { action: "daily_digest" }
    | {
        action: "debtor_reminder";
        customer_phone: string;
        customer_name: string;
        balance: number;
      }
) {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("whatsapp-alerts", {
    body: payload,
  });
  if (error) {
    console.warn("WhatsApp alert skipped/failed:", error.message);
  }
  return data;
}
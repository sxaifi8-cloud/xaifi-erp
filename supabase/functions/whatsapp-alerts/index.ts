import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

async function sendWhatsAppMessage(toPhone: string, bodyText: string) {
  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");

  if (!token || !phoneNumberId) {
    throw new Error(
      "Missing WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID secrets."
    );
  }

  // Strip spaces, dashes, and leading '+' for WhatsApp Cloud API format (e.g. 923001234567)
  const cleanRecipient = toPhone.replace(/[^\d]/g, "");

  const response = await fetch(
    `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: cleanRecipient,
        type: "text",
        text: { body: bodyText },
      }),
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error?.message || "WhatsApp API request failed.");
  }
  return data;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ownerPhone = Deno.env.get("OWNER_WHATSAPP_NUMBER") || "";

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const payload = await req.json();
    const { action } = payload;

    // 1. INSTANT POS SALE RECEIPT
    if (action === "sale_receipt") {
      const {
        customer_phone,
        customer_name,
        invoice_no,
        total,
        paid_amount,
        operator_name,
      } = payload;

      if (!customer_phone) {
        return new Response(
          JSON.stringify({ skipped: true, reason: "No customer phone" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const balanceDue = Math.max(0, Number(total) - Number(paid_amount));
      const msg = [
        `*Receipt: ${invoice_no}*`,
        `Customer: ${customer_name || "Valued Customer"}`,
        `Total Amount: ${Number(total).toFixed(2)}`,
        `Paid: ${Number(paid_amount).toFixed(2)}`,
        balanceDue > 0 ? `Balance Due: ${balanceDue.toFixed(2)}` : `Status: PAID`,
        `Recorded by: ${operator_name || "Counter"}`,
        ``,
        `_Powered by Xaifi Digital Marketing Agency_`,
      ].join("\n");

      const result = await sendWhatsAppMessage(customer_phone, msg);
      return new Response(JSON.stringify({ ok: true, result }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. DAILY OWNER DIGEST (Sales, Low Stock & Near Expiry)
    if (action === "daily_digest") {
      if (!ownerPhone) {
        throw new Error("OWNER_WHATSAPP_NUMBER secret is not configured.");
      }

      const today = new Date().toISOString().slice(0, 10);

      const [salesRes, lowStockRes, nearExpiryRes] = await Promise.all([
        supabase
          .from("sales")
          .select("total, transaction_type")
          .gte("created_at", `${today}T00:00:00Z`),
        supabase.from("view_low_stock").select("name, qty_on_hand, unit"),
        supabase
          .from("view_near_expiry")
          .select("name, expiry_date, qty_on_hand, unit"),
      ]);

      const todaySales = (salesRes.data ?? []).reduce(
        (sum, s) =>
          s.transaction_type === "sale"
            ? sum + Number(s.total || 0)
            : sum - Number(s.total || 0),
        0
      );

      const lowItems = lowStockRes.data ?? [];
      const expItems = nearExpiryRes.data ?? [];

      const lowLines =
        lowItems.length > 0
          ? lowItems
              .slice(0, 8)
              .map((i) => `- ${i.name}: ${i.qty_on_hand} ${i.unit}`)
              .join("\n")
          : "- None";

      const expLines =
        expItems.length > 0
          ? expItems
              .slice(0, 8)
              .map(
                (i) =>
                  `- ${i.name} (${i.qty_on_hand} ${i.unit}) exp ${i.expiry_date}`
              )
              .join("\n")
          : "- None";

      const digestMsg = [
        `*Xaifi ERP Daily Summary (${today})*`,
        `Net Sales Today: *${todaySales.toFixed(2)}*`,
        ``,
        `*Low Stock Alerts (${lowItems.length}):*`,
        lowLines,
        ``,
        `*Near Expiry Alerts (${expItems.length}):*`,
        expLines,
        ``,
        `_Powered by Xaifi Digital Marketing Agency_`,
      ].join("\n");

      const result = await sendWhatsAppMessage(ownerPhone, digestMsg);
      return new Response(JSON.stringify({ ok: true, result }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. DEBTOR PAYMENT REMINDER
    if (action === "debtor_reminder") {
      const { customer_phone, customer_name, balance } = payload;
      if (!customer_phone) {
        throw new Error("Customer phone number is required.");
      }

      const reminderMsg = [
        `Hello *${customer_name}*,`,
        `This is a friendly reminder regarding your outstanding account balance of *${Number(
          balance
        ).toFixed(2)}*.`,
        `Thank you for your business!`,
        ``,
        `_Powered by Xaifi Digital Marketing Agency_`,
      ].join("\n");

      const result = await sendWhatsAppMessage(customer_phone, reminderMsg);
      return new Response(JSON.stringify({ ok: true, result }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ error: "Unknown action specified." }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Unexpected error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
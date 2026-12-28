import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { orderId } = req.body;
  const { data: order } = await supabase
    .from("orders").select("*").eq("id", orderId).single();

  if (!order || !order.amount) {
    return res.status(400).json({ error: "Price not set yet" });
  }
  if (order.status === "paid") {
    return res.status(400).json({ error: "Already paid" });
  }

  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: order.email,
      amount: order.amount * 100,
      channels: ["card", "bank_transfer"],
      metadata: { orderId: order.id },
      callback_url: `${process.env.SITE_URL}/dashboard.html`
    })
  });

  const data = await response.json();
  if (!data.status) return res.status(400).json({ error: data.message });
  return res.json({ url: data.data.authorization_url });
}

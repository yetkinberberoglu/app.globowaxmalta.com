// Netlify serverless function — keeps WEBHOOK_SECRET out of the browser
// bundle. The React app (client-side, no server of its own) calls this
// same-origin endpoint instead of Globowax Club directly; this function
// holds the real secret (set as a Netlify environment variable on THIS
// site) and forwards the report.

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method not allowed" };
  }

  let payload;
  try {
    payload = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Invalid JSON" }) };
  }

  const CLUB_URL = process.env.GLOBOWAX_CLUB_URL || "https://loyalty.globowaxmalta.com";
  const secret = process.env.WEBHOOK_SECRET;

  if (!secret) {
    console.error("WEBHOOK_SECRET is not set on this Netlify site");
    return { statusCode: 500, body: JSON.stringify({ error: "Server not configured" }) };
  }

  try {
    const res = await fetch(`${CLUB_URL}/api/webhooks/transaction`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Secret": secret,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return { statusCode: res.status, body: JSON.stringify(data) };
  } catch (err) {
    console.error("Failed to reach Globowax Club:", err);
    // Never let a Club outage break check-in/delivery in this app — log
    // and report a soft failure instead of throwing.
    return { statusCode: 200, body: JSON.stringify({ ok: false, error: "Could not reach Globowax Club" }) };
  }
};

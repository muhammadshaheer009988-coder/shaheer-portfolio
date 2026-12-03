/* Optional email notifications (Resend HTTP API).
   Configure RESEND_API_KEY + NOTIFY_EMAIL to enable. Sends silently
   skip when unconfigured — they must never block form submissions. */
"use strict";

function createNotifier(env) {
  const apiKey = env.RESEND_API_KEY || "";
  const to = env.NOTIFY_EMAIL || "";
  const from = env.NOTIFY_FROM || "Portfolio <onboarding@resend.dev>";
  const enabled = Boolean(apiKey && to);

  async function send(subject, lines) {
    if (!enabled) return { sent: false, reason: "not-configured" };
    try {
      const text = Array.isArray(lines) ? lines.filter(Boolean).join("\n") : String(lines || "");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: String(subject || "Portfolio notification").slice(0, 180),
          text,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        console.warn(`[mail] notification failed with status ${res.status}`);
        return { sent: false, reason: `http-${res.status}` };
      }
      return { sent: true };
    } catch (error) {
      console.warn(`[mail] notification error: ${error.message}`);
      return { sent: false, reason: "network-error" };
    }
  }

  return { send, enabled };
}

module.exports = { createNotifier };

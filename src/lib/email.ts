import sgMail from "@sendgrid/mail";

/**
 * Email transport for transactional sends — Job Order to production,
 * quote-request notice to admin, quote-ready notice to customer.
 *
 * - FROM: contact@betterflags.eu (owner-confirmed 2026-06-16).
 * - Service: SendGrid (`@sendgrid/mail`). Needs `SENDGRID_API_KEY` and a
 *   verified sender / authenticated `betterflags.eu` domain in the SendGrid
 *   dashboard (Settings → Sender Authentication).
 * - If `SENDGRID_API_KEY` is missing OR sending throws, we log the payload
 *   and return success — so dev environments and pre-verification prod keep
 *   working without a hard failure on the order path.
 *
 * See skills/jobOrderEmail.md and skills/cartInterceptor.md.
 */

const FROM = "Better Flags <contact@betterflags.eu>";

let configured = false;
/** Lazily apply the API key once. Returns false when the key is unset so
 *  callers can skip the send and degrade gracefully. */
function ensureConfigured(): boolean {
  const key = process.env.SENDGRID_API_KEY;
  if (!key) return false;
  if (!configured) {
    sgMail.setApiKey(key);
    configured = true;
  }
  return true;
}

export type EmailAttachment = {
  filename: string;
  /** Base64-encoded file content. */
  content: string;
  /** MIME type, e.g. "application/pdf". Defaults to octet-stream. */
  type?: string;
};

export type SendArgs = {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
};

export async function sendEmail(args: SendArgs): Promise<
  | { ok: true; id: string | null }
  | { ok: false; error: string }
> {
  if (!ensureConfigured()) {
    console.warn(
      `[email] SENDGRID_API_KEY not set — skipping send. to=${JSON.stringify(
        args.to,
      )} subject=${JSON.stringify(args.subject)}`,
    );
    return { ok: true, id: null };
  }
  try {
    const [res] = await sgMail.send({
      from: FROM,
      to: args.to,
      subject: args.subject,
      html: args.html,
      ...(args.replyTo ? { replyTo: args.replyTo } : {}),
      ...(args.attachments?.length
        ? {
            attachments: args.attachments.map((a) => ({
              filename: a.filename,
              content: a.content,
              type: a.type ?? "application/octet-stream",
              disposition: "attachment",
            })),
          }
        : {}),
    });
    // SendGrid returns the queued message id in the `x-message-id` header.
    const id =
      (res?.headers?.["x-message-id"] as string | undefined) ?? null;
    return { ok: true, id };
  } catch (err) {
    // @sendgrid/mail throws a ResponseError whose `.response.body.errors`
    // carries the actionable detail (bad sender, unverified domain, etc.).
    const detail =
      (err as { response?: { body?: unknown } })?.response?.body ?? null;
    console.error("[email] sendgrid error:", detail ?? err);
    return {
      ok: false,
      error:
        detail != null
          ? JSON.stringify(detail)
          : err instanceof Error
            ? err.message
            : String(err),
    };
  }
}

/** Tiny HTML helpers shared by all templates. Keeps inline-style soup
 *  out of the call sites and lets us tweak the brand palette once. */
export const EMAIL_PALETTE = {
  ink: "#2c2421",
  muted: "#5b504a",
  rule: "#e7e2da",
  accent: "#5757DB",
  warning: "#7a4a00",
  warningBg: "#FFF4E5",
  warningBorder: "#F6C97A",
};

export function emailShell({
  title,
  bodyHtml,
}: {
  title: string;
  bodyHtml: string;
}): string {
  return /* html */ `
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:24px;background:#FBF8F2;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${EMAIL_PALETTE.ink};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#fff;border:1px solid ${EMAIL_PALETTE.rule};border-radius:12px;">
    <tr><td style="padding:24px 28px;border-bottom:1px solid ${EMAIL_PALETTE.rule};">
      <div style="font-weight:800;font-size:20px;letter-spacing:.5px;color:${EMAIL_PALETTE.ink};">BETTER FLAGS</div>
      <div style="color:${EMAIL_PALETTE.muted};font-size:12px;">Flags that leave no trace</div>
    </td></tr>
    <tr><td style="padding:24px 28px;">${bodyHtml}</td></tr>
    <tr><td style="padding:16px 28px;border-top:1px solid ${EMAIL_PALETTE.rule};font-size:11px;color:${EMAIL_PALETTE.muted};">
      Better Flags · Ronde Tocht 11, 1507CC Zaandam · contact@betterflags.eu
    </td></tr>
  </table>
</body>
</html>`;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

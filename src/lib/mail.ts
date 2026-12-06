import "server-only";
import nodemailer from "nodemailer";
import { AppError } from "./errors";

/* Outgoing email over SMTP. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM.
   Without SMTP_HOST (local development) the message is printed to the server log instead of sent. */

let transport: nodemailer.Transporter | null = null;

export const mailConfigured = () => !!process.env.SMTP_HOST;

export async function sendMail(to: string, subject: string, text: string, html?: string) {
  if (!mailConfigured()) {
    console.log(`\n[mail: SMTP not configured, not sent]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
    return;
  }
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await transport.sendMail({ from: process.env.MAIL_FROM || "Phamatrico <no-reply@phamatrico.app>", to, subject, text, html });
}

/** Absolute base URL for links in emails. Production requires APP_URL: building links from the request's Host
    header would let anyone send a victim a reset link pointing at another site. Development falls back to the host. */
export function appUrl(h: Headers) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new AppError("The server's APP_URL setting is missing, so links cannot be created. Set APP_URL to the site's public address (e.g. https://app.phamatrico.com) and restart.");
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

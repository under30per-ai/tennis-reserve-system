import * as Sentry from "@sentry/nextjs";
import { notifyDiscord, redact } from "@/lib/discord";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV || "development",
  tracesSampleRate: 0.1,
  beforeSend(event, hint) {
    const error = hint?.originalException;
    notifyDiscord({
      title: "Server Error",
      description: redact(
        error instanceof Error ? error.message : String(error ?? "Unknown error"),
      ),
      severity: "error",
      fields: [
        { name: "URL", value: redact(event.request?.url ?? "N/A"), inline: true },
      ],
    });
    return event;
  },
});

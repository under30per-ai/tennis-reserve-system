const WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;

const SENSITIVE_PATH_RE = /\/(invite|reset-password)\/[A-Za-z0-9._~-]+/g;
const QUERY_STRING_RE = /\?[^\s'")}\]]+/g;

/** URLやメッセージ中のトークン・クエリパラメータを除去する */
export function redact(text: string): string {
  return text
    .replace(SENSITIVE_PATH_RE, '/$1/[REDACTED]')
    .replace(QUERY_STRING_RE, '?[REDACTED]');
}

type Severity = 'error' | 'warn' | 'info';

export function notifyDiscord(params: {
  title: string;
  description: string;
  severity?: Severity;
  fields?: { name: string; value: string; inline?: boolean }[];
}): void {
  if (!WEBHOOK_URL) return;

  const color = { error: 0xff0000, warn: 0xffa500, info: 0x3498db }[params.severity ?? 'error'];
  const env = process.env.NEXT_PUBLIC_VERCEL_ENV ?? 'development';
  const icon = params.severity === 'warn' ? '🟡' : params.severity === 'info' ? 'ℹ️' : '🔴';

  const safeFields = (params.fields ?? []).map((f) => ({
    ...f,
    value: redact(f.value),
  }));

  fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      embeds: [
        {
          title: `${icon} ${params.title}`,
          description: redact(params.description).slice(0, 2000),
          color,
          fields: [
            { name: 'Environment', value: env, inline: true },
            ...safeFields,
          ],
          timestamp: new Date().toISOString(),
        },
      ],
    }),
  }).catch(() => {});
}

const WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;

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

  fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      embeds: [
        {
          title: `${icon} ${params.title}`,
          description: params.description.slice(0, 2000),
          color,
          fields: [
            { name: 'Environment', value: env, inline: true },
            ...(params.fields ?? []),
          ],
          timestamp: new Date().toISOString(),
        },
      ],
    }),
  }).catch(() => {});
}

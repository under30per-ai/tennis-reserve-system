import { db } from '@/db';
import { auditLogs } from '@/db/schema';
import { notifyDiscord } from '@/lib/discord';

/**
 * Record an audit log entry for admin operations.
 * Fire-and-forget — never throws to avoid disrupting the main operation.
 */
export async function writeAuditLog(params: {
  actorId: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorId: params.actorId,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? null,
      details: params.details ?? '',
    });
  } catch (err) {
    notifyDiscord({
      title: '監査ログ書き込み失敗',
      description: err instanceof Error ? err.message : String(err),
      severity: 'warn',
      fields: [
        { name: 'Action', value: params.action, inline: true },
        { name: 'TargetType', value: params.targetType, inline: true },
      ],
    });
  }
}

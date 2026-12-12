'use server';

import { randomBytes } from 'node:crypto';
import { db } from '@/db';
import { members, chatMessages } from '@/db/schema';
import { toMember } from '@/db/mappers';
import { eq, or, ilike, inArray } from 'drizzle-orm';
import type { Member, LessonLevel } from '@/domain/models';
import { getRandomAvatarColor } from '@/lib/utils';
import { sendInvitationEmail } from '@/lib/email';
import { validatePassword } from '@/lib/validators';
import { hashPassword } from '@/lib/password';
import { checkRateLimit } from '@/lib/rate-limit';
import { writeAuditLog } from '@/lib/audit-log';
import { requireAdmin, requireAuth } from '@/app/actions/auth';
import { withAdminWrite } from '@/app/actions/admin-guard';
import { buildPartialUpdate } from '@/lib/db-utils';
import { unstable_cache, revalidateTag } from 'next/cache';

export async function getMembers(): Promise<Member[]> {
  await requireAdmin();
  const rows = await db.select().from(members).limit(1000);
  return rows.map(toMember);
}

const fetchMemberById = (id: string) =>
  unstable_cache(
    async () => {
      const rows = await db.select().from(members).where(eq(members.id, id));
      return rows.length > 0 ? toMember(rows[0]) : null;
    },
    [`member-${id}`],
    { tags: [`member:${id}`], revalidate: 300 }
  )();

export async function getMemberById(id: string): Promise<Member | null> {
  const user = await requireAuth();
  // 管理者以外は自分のIDのみ取得可能
  if (user.role !== 'admin' && user.memberId !== id) {
    throw new Error('権限がありません');
  }
  return fetchMemberById(id);
}

export async function getMembersByIds(ids: string[]): Promise<Record<string, Member>> {
  await requireAdmin();
  if (ids.length === 0) return {};
  const uniqueIds = [...new Set(ids)];
  const rows = await db.select().from(members).where(inArray(members.id, uniqueIds));
  const map: Record<string, Member> = {};
  for (const row of rows) {
    const member = toMember(row);
    map[member.id] = member;
  }
  return map;
}

// Internal helper — not exported as a server action
async function getMemberByEmailInternal(email: string): Promise<Member | null> {
  const rows = await db.select().from(members).where(eq(members.email, email));
  return rows.length > 0 ? toMember(rows[0]) : null;
}

// Internal helper — not exported as a server action
async function createMemberInternal(
  data: Omit<Member, 'id' | 'createdAt' | 'updatedAt' | 'avatarColor' | 'inviteToken' | 'inviteExpiresAt'> & {
    password?: string | null;
    inviteToken?: string | null;
    inviteExpiresAt?: Date | null;
  }
): Promise<Member> {
  const rows = await db
    .insert(members)
    .values({
      name: data.name,
      nameKana: data.nameKana,
      email: data.email,
      phone: data.phone,
      level: data.level,
      membershipType: data.membershipType,
      joinDate: data.joinDate,
      isActive: data.isActive,
      notes: data.notes,
      password: data.password ?? null,
      inviteToken: data.inviteToken ?? null,
      inviteExpiresAt: data.inviteExpiresAt ?? null,
      avatarColor: getRandomAvatarColor(),
      remainingTransfers: data.remainingTransfers,
    })
    .returning();
  return toMember(rows[0]);
}

export async function createMember(
  data: Omit<Member, 'id' | 'createdAt' | 'updatedAt' | 'avatarColor' | 'inviteToken' | 'inviteExpiresAt'>
): Promise<Member> {
  return withAdminWrite(async () => {
    const inviteToken = randomBytes(32).toString('hex');
    const inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const member = await createMemberInternal({
      ...data,
      isActive: false,
      password: null,
      inviteToken,
      inviteExpiresAt,
    });

    await writeAuditLog({ actorId: 'admin', action: 'create', targetType: 'member', targetId: member.id, details: `会員作成（招待）: ${data.name}` });

    await sendInvitationEmail(data.email, data.name, inviteToken);

    return member;
  });
}

const MEMBER_UPDATE_KEYS = [
  'name', 'nameKana', 'email', 'phone', 'level',
  'membershipType', 'joinDate', 'isActive', 'notes',
  'avatarColor', 'remainingTransfers',
] as const;

export async function updateMember(id: string, data: Partial<Member> & { password?: string }): Promise<Member | null> {
  return withAdminWrite(async () => {
    const values = buildPartialUpdate(data, MEMBER_UPDATE_KEYS, { updatedAt: new Date() });
    if (data.password !== undefined) values.password = await hashPassword(data.password);

    const rows = await db.update(members).set(values).where(eq(members.id, id)).returning();
    revalidateTag(`member:${id}`, 'max');
    if (rows.length > 0) {
      await writeAuditLog({ actorId: 'admin', action: 'update', targetType: 'member', targetId: id, details: `会員更新: ${Object.keys(values).join(', ')}` });
    }
    return rows.length > 0 ? toMember(rows[0]) : null;
  });
}

export async function deleteMember(id: string): Promise<void> {
  return withAdminWrite(async () => {
    // chatMessagesはvarchar型のFKのためCASCADEが効かない→手動削除
    await db.delete(chatMessages).where(
      or(eq(chatMessages.senderId, id), eq(chatMessages.receiverId, id))
    );
    // 他の関連テーブル(reservations, notifications, memberTickets, eventRegistrations)は
    // ON DELETE CASCADEで自動削除される
    await db.delete(members).where(eq(members.id, id));
    await writeAuditLog({ actorId: 'admin', action: 'delete', targetType: 'member', targetId: id });
  });
}

export async function searchMembers(query: string): Promise<Member[]> {
  await requireAdmin();
  const escaped = query.replace(/[%_\\]/g, '\\$&');
  const pattern = `%${escaped}%`;
  const rows = await db
    .select()
    .from(members)
    .where(
      or(
        ilike(members.name, pattern),
        ilike(members.nameKana, pattern),
        ilike(members.email, pattern)
      )
    )
    .limit(100);
  return rows.map(toMember);
}

export async function getInvitation(token: string): Promise<
  { success: true; member: Pick<Member, 'name' | 'email' | 'level' | 'membershipType'> } |
  { success: false; error: string }
> {
  const rows = await db.select().from(members).where(eq(members.inviteToken, token));
  if (rows.length === 0) {
    return { success: false, error: '招待リンクが無効です。' };
  }
  const row = rows[0];
  if (!row.inviteExpiresAt || new Date() > row.inviteExpiresAt) {
    return { success: false, error: '招待リンクの有効期限が切れています。管理者にお問い合わせください。' };
  }
  return {
    success: true,
    member: {
      name: row.name,
      email: row.email,
      level: row.level as LessonLevel,
      membershipType: row.membershipType as Member['membershipType'],
    },
  };
}

export async function acceptInvitation(
  token: string,
  password: string
): Promise<{ success: true } | { success: false; error: string }> {
  // Rate limit: 10 attempts per 15 minutes per token
  const rl = await checkRateLimit(token, 'acceptInvitation', 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    const minutes = Math.ceil(rl.retryAfterMs / 60000);
    return { success: false, error: `試行回数が上限に達しました。${minutes}分後に再度お試しください。` };
  }

  const passwordError = validatePassword(password);
  if (passwordError) return { success: false, error: passwordError };

  const rows = await db.select().from(members).where(eq(members.inviteToken, token));
  if (rows.length === 0) {
    return { success: false, error: '招待リンクが無効です。' };
  }
  const row = rows[0];
  if (!row.inviteExpiresAt || new Date() > row.inviteExpiresAt) {
    return { success: false, error: '招待リンクの有効期限が切れています。管理者にお問い合わせください。' };
  }

  const hashedPassword = await hashPassword(password);
  await db
    .update(members)
    .set({
      password: hashedPassword,
      inviteToken: null,
      inviteExpiresAt: null,
      isActive: true,
      updatedAt: new Date(),
    })
    .where(eq(members.id, row.id));

  revalidateTag(`member:${row.id}`, 'max');
  await writeAuditLog({ actorId: row.id, action: 'accept_invitation', targetType: 'member', targetId: row.id, details: '招待承諾・パスワード設定完了' });

  return { success: true };
}

export async function resendInvitation(memberId: string): Promise<{ success: true } | { success: false; error: string }> {
  return withAdminWrite(async () => {
    const rows = await db.select().from(members).where(eq(members.id, memberId));
    if (rows.length === 0) {
      return { success: false, error: '会員が見つかりません。' };
    }
    const row = rows[0];
    if (row.password !== null) {
      return { success: false, error: 'この会員は既にパスワードを設定済みです。' };
    }

    const inviteToken = randomBytes(32).toString('hex');
    const inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await db
      .update(members)
      .set({ inviteToken, inviteExpiresAt, updatedAt: new Date() })
      .where(eq(members.id, memberId));

    revalidateTag(`member:${memberId}`, 'max');

    await sendInvitationEmail(row.email, row.name, inviteToken);
    await writeAuditLog({ actorId: 'admin', action: 'resend_invitation', targetType: 'member', targetId: memberId, details: `招待再送: ${row.name}` });

    return { success: true };
  });
}

export async function getMembersByLevel(level: LessonLevel): Promise<Member[]> {
  await requireAuth();
  const rows = await db
    .select()
    .from(members)
    .where(eq(members.level, level));
  return rows.filter(r => r.isActive).map(toMember);
}

export async function updateOwnProfile(data: {
  name?: string;
  nameKana?: string;
  phone?: string;
}): Promise<Member | null> {
  const user = await requireAuth();
  if (user.role === 'admin' || !user.memberId) {
    throw new Error('会員のみ使用可能です');
  }

  const values: Record<string, unknown> = { updatedAt: new Date() };
  if (data.name !== undefined) values.name = data.name;
  if (data.nameKana !== undefined) values.nameKana = data.nameKana;
  if (data.phone !== undefined) values.phone = data.phone;

  const rows = await db
    .update(members)
    .set(values)
    .where(eq(members.id, user.memberId))
    .returning();
  revalidateTag(`member:${user.memberId}`, 'max');
  return rows.length > 0 ? toMember(rows[0]) : null;
}

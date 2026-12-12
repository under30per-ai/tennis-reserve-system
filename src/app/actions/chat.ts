'use server';

import { db } from '@/db';
import { chatMessages, members } from '@/db/schema';
import { toChatMessage } from '@/db/mappers';
import { eq, and, or, desc, count, inArray } from 'drizzle-orm';
import type { ChatMessage, ChatThread, SenderRole } from '@/domain/models';
import { requireAuth } from '@/app/actions/auth';
import { containsProhibitedContent } from '@/lib/content-filter';

export async function sendMessage(
  receiverId: string,
  message: string
): Promise<ChatMessage> {
  const user = await requireAuth();

  // メッセージ長バリデーション
  if (!message || message.trim().length === 0) {
    throw new Error('メッセージを入力してください');
  }
  if (message.length > 5000) {
    throw new Error('メッセージは5000文字以内で入力してください');
  }

  // 不適切なコンテンツのフィルタリング
  if (containsProhibitedContent(message)) {
    throw new Error('不適切な表現が含まれています。内容を修正してください。');
  }

  const senderId = user.role === 'admin' ? 'admin' : user.memberId!;
  const senderRole: SenderRole = user.role === 'admin' ? 'admin' : 'member';

  // 会員からの送信は管理者宛のみ許可
  if (user.role !== 'admin') {
    if (receiverId !== 'admin') {
      throw new Error('会員同士の直接メッセージは利用できません');
    }
  } else {
    // 管理者からの送信はreceiverIdがmembersテーブルに存在することを確認
    const memberRows = await db
      .select({ id: members.id })
      .from(members)
      .where(eq(members.id, receiverId));
    if (memberRows.length === 0) {
      throw new Error('送信先の会員が見つかりません');
    }
  }

  const rows = await db
    .insert(chatMessages)
    .values({
      senderId,
      senderRole,
      receiverId,
      message: message.trim(),
    })
    .returning();
  return toChatMessage(rows[0]);
}

export async function getConversation(partnerId: string): Promise<ChatMessage[]> {
  const user = await requireAuth();
  const myId = user.role === 'admin' ? 'admin' : user.memberId!;

  // 会員は自分と管理者の会話のみ取得可能
  if (user.role !== 'admin' && partnerId !== 'admin') {
    throw new Error('権限がありません');
  }

  const rows = await db
    .select()
    .from(chatMessages)
    .where(
      or(
        and(eq(chatMessages.senderId, myId), eq(chatMessages.receiverId, partnerId)),
        and(eq(chatMessages.senderId, partnerId), eq(chatMessages.receiverId, myId))
      )
    )
    .orderBy(chatMessages.createdAt)
    .limit(500);
  return rows.map(toChatMessage);
}

export async function getConversationList(): Promise<ChatThread[]> {
  const user = await requireAuth();
  const myId = user.role === 'admin' ? 'admin' : user.memberId!;

  const rows = await db
    .select()
    .from(chatMessages)
    .where(
      or(eq(chatMessages.senderId, myId), eq(chatMessages.receiverId, myId))
    )
    .orderBy(desc(chatMessages.createdAt))
    .limit(1000);

  const messages = rows.map(toChatMessage);
  const threadMap = new Map<string, { messages: ChatMessage[]; unread: number }>();

  for (const msg of messages) {
    const partnerId = msg.senderId === myId ? msg.receiverId : msg.senderId;
    if (!threadMap.has(partnerId)) {
      threadMap.set(partnerId, { messages: [], unread: 0 });
    }
    const thread = threadMap.get(partnerId)!;
    thread.messages.push(msg);
    if (!msg.isRead && msg.receiverId === myId) {
      thread.unread++;
    }
  }

  // Fetch partner names
  const partnerIds = [...threadMap.keys()].filter((id) => id !== 'admin');
  const memberRows =
    partnerIds.length > 0
      ? await db.select({ id: members.id, name: members.name }).from(members).where(
          inArray(members.id, partnerIds)
        )
      : [];
  const memberMap = new Map(memberRows.map((r) => [r.id, r.name]));

  const threads: ChatThread[] = [];
  for (const [partnerId, data] of threadMap) {
    const lastMsg = data.messages[0];
    const partnerName =
      partnerId === 'admin' ? '管理者' : memberMap.get(partnerId) ?? '不明';
    threads.push({
      partnerId,
      partnerName,
      lastMessage: lastMsg.message,
      lastMessageAt: lastMsg.createdAt,
      unreadCount: data.unread,
    });
  }

  return threads.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}

export async function markMessagesAsRead(partnerId: string): Promise<void> {
  const user = await requireAuth();
  const myId = user.role === 'admin' ? 'admin' : user.memberId!;

  await db
    .update(chatMessages)
    .set({ isRead: true })
    .where(
      and(
        eq(chatMessages.senderId, partnerId),
        eq(chatMessages.receiverId, myId),
        eq(chatMessages.isRead, false)
      )
    );
}

export async function getPartnerName(partnerId: string): Promise<string> {
  const user = await requireAuth();
  // 会員は管理者名のみ取得可能、管理者は任意の会員名を取得可能
  if (user.role !== 'admin' && partnerId !== 'admin') {
    throw new Error('権限がありません');
  }
  if (partnerId === 'admin') return '管理者';
  const rows = await db.select({ name: members.name }).from(members).where(eq(members.id, partnerId));
  return rows.length > 0 ? rows[0].name : '不明';
}

export async function getUnreadMessageCount(): Promise<number> {
  const user = await requireAuth();
  const myId = user.role === 'admin' ? 'admin' : user.memberId!;

  const rows = await db
    .select({ value: count() })
    .from(chatMessages)
    .where(
      and(eq(chatMessages.receiverId, myId), eq(chatMessages.isRead, false))
    );
  return rows[0]?.value ?? 0;
}

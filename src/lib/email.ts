import { Resend } from 'resend';
import type { TrialStatus } from '@/domain/models';
import { notifyDiscord, redact } from '@/lib/discord';

const resend = new Resend(process.env.RESEND_API_KEY);

function getFromAddress() {
  const env = process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV;
  if (env === 'production') return 'Love-All <noreply@l0ve-all.com>';
  if (env === 'preview') return 'Love-All <noreply@l0ve-all.dev>';
  return 'Love-All <onboarding@resend.dev>';
}

const FROM_ADDRESS = getFromAddress();

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getBaseUrl(): string {
  const env = process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV;
  if (env === 'production') return 'https://l0ve-all.com';
  if (env === 'preview') return 'https://l0ve-all.dev';
  return 'http://localhost:3000';
}

export async function sendInvitationEmail(email: string, name: string, inviteToken: string) {
  const inviteUrl = `${getBaseUrl()}/invite/${inviteToken}`;
  try {
    await resend.emails.send({
      from: FROM_ADDRESS,
      to: email,
      subject: '【Love-All】会員登録のご案内',
      html: `
        <p>${escapeHtml(name)} 様</p>
        <p>Love-All テニススクールへようこそ。</p>
        <p>以下のリンクからパスワードを設定して、会員登録を完了してください。</p>
        <p><a href="${escapeHtml(inviteUrl)}">${escapeHtml(inviteUrl)}</a></p>
        <p>このリンクの有効期限は1週間です。</p>
        <p>※ 心当たりのない場合は、このメールを無視してください。</p>
      `,
    });
  } catch (err) {
    notifyDiscord({
      title: 'メール送信失敗: 招待メール',
      description: redact(err instanceof Error ? err.message : String(err)),
      severity: 'error',
      fields: [{ name: '宛先', value: email, inline: true }],
    });
    throw err;
  }
}

export async function sendTrialConfirmation(email: string, name: string) {
  try {
    await resend.emails.send({
      from: FROM_ADDRESS,
      to: email,
      subject: '【Love-All】体験レッスンのお申込みを受け付けました',
      html: `<p>${escapeHtml(name)} 様</p><p>体験レッスンのお申込みありがとうございます。</p><p>内容を確認の上、担当者よりご連絡いたします。</p>`,
    });
  } catch (err) {
    notifyDiscord({
      title: 'メール送信失敗: 体験レッスン確認',
      description: err instanceof Error ? err.message : String(err),
      severity: 'error',
      fields: [{ name: '宛先', value: email, inline: true }],
    });
    throw err;
  }
}

const TRIAL_STATUS_MESSAGES: Record<TrialStatus, string> = {
  pending: 'お申込みを受け付けました。審査中です。',
  approved: '体験レッスンが承認されました。当日お待ちしております。',
  rejected: '申し訳ございませんが、今回はご希望に添えませんでした。',
  completed: '体験レッスンにご参加いただきありがとうございました。',
  no_show: '体験レッスンにご参加いただけなかったようです。',
};

export async function sendTrialStatusUpdate(email: string, name: string, status: TrialStatus) {
  try {
    await resend.emails.send({
      from: FROM_ADDRESS,
      to: email,
      subject: '【Love-All】体験レッスン申込の状況更新',
      html: `<p>${escapeHtml(name)} 様</p><p>${TRIAL_STATUS_MESSAGES[status]}</p>`,
    });
  } catch (err) {
    notifyDiscord({
      title: 'メール送信失敗: ステータス更新',
      description: err instanceof Error ? err.message : String(err),
      severity: 'error',
      fields: [{ name: '宛先', value: email, inline: true }],
    });
    throw err;
  }
}

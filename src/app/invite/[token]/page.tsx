'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { getInvitation, acceptInvitation } from '@/app/actions/members';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import TennisBallIcon from '@/components/tennis/TennisBallIcon';
import CourtBackground from '@/components/tennis/CourtBackground';
import { LEVEL_LABELS, MEMBERSHIP_LABELS } from '@/lib/constants';
import type { LessonLevel, MembershipType } from '@/types';

export default function InvitePage() {
  const router = useRouter();
  const params = useParams();
  const token = params.token as string;

  const [memberInfo, setMemberInfo] = useState<{
    name: string;
    email: string;
    level: LessonLevel;
    membershipType: MembershipType;
  } | null>(null);
  const [pageError, setPageError] = useState('');
  const [loading, setLoading] = useState(true);

  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getInvitation(token).then((result) => {
      if (result.success) {
        setMemberInfo(result.member as typeof memberInfo);
      } else {
        setPageError(result.error);
      }
      setLoading(false);
    });
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (password.length < 8) {
      setFormError('パスワードは8文字以上で入力してください');
      return;
    }
    if (!/[a-zA-Z]/.test(password)) {
      setFormError('パスワードにはアルファベットを含めてください');
      return;
    }
    if (!/[0-9]/.test(password)) {
      setFormError('パスワードには数字を含めてください');
      return;
    }
    if (password !== passwordConfirm) {
      setFormError('パスワードが一致しません');
      return;
    }

    setSubmitting(true);
    try {
      const result = await acceptInvitation(token, password);
      if (result.success) {
        router.push('/login?registered=1');
      } else {
        setFormError(result.error);
      }
    } catch {
      setFormError('登録中にエラーが発生しました');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative">
      <CourtBackground opacity={0.06} />

      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="bg-court-green rounded-full p-4 shadow-lg">
              <TennisBallIcon size={48} />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-net-dark">会員登録</h1>
          <p className="text-sm text-gray-500 mt-1">Love-All 予約管理システム</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl border border-court-grass/10 overflow-hidden">
          {loading ? (
            <div className="p-6 text-center text-gray-500">読み込み中...</div>
          ) : pageError ? (
            <div className="p-6">
              <div className="bg-red-50 text-red-600 text-sm p-4 rounded-lg text-center">
                {pageError}
              </div>
            </div>
          ) : memberInfo ? (
            <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                <h2 className="text-sm font-semibold text-gray-700 mb-2">登録内容</h2>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="text-gray-500">氏名</div>
                  <div className="text-net-gray font-medium">{memberInfo.name}</div>
                  <div className="text-gray-500">メール</div>
                  <div className="text-net-gray font-medium break-all">{memberInfo.email}</div>
                  <div className="text-gray-500">レベル</div>
                  <div className="text-net-gray font-medium">{LEVEL_LABELS[memberInfo.level]}</div>
                  <div className="text-gray-500">会員種別</div>
                  <div className="text-net-gray font-medium">{MEMBERSHIP_LABELS[memberInfo.membershipType]}</div>
                </div>
              </div>

              <Input
                label="パスワード"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="英字・数字を含む8文字以上"
                required
              />
              <Input
                label="パスワード（確認）"
                type="password"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                placeholder="パスワード（確認）"
                required
              />

              {formError && (
                <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg">
                  {formError}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? '登録中...' : '登録を完了する'}
              </Button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}

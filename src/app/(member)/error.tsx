'use client';

import { useEffect } from 'react';
import Button from '@/components/ui/Button';

function isStaleDeploymentError(error: Error): boolean {
  return error.message.includes('Failed to find Server Action')
    || (error as Error & { digest?: string }).digest === 'NEXT_NOT_FOUND';
}

export default function MemberError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    if (isStaleDeploymentError(error)) {
      window.location.reload();
    }
  }, [error]);

  if (isStaleDeploymentError(error)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] p-4">
        <h2 className="text-xl font-bold text-net-dark mb-2">新しいバージョンに更新中...</h2>
        <p className="text-sm text-gray-500 mb-4">ページを再読み込みしています</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] p-4">
      <h2 className="text-xl font-bold text-net-dark mb-2">エラーが発生しました</h2>
      <p className="text-sm text-gray-500 mb-4">予期しないエラーが発生しました</p>
      <Button onClick={reset}>再試行</Button>
    </div>
  );
}

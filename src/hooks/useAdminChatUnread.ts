'use client';

import { useState, useCallback, useEffect } from 'react';
import { getUnreadMessageCount } from '@/app/actions/chat';

export default function useAdminChatUnread() {
  const [unreadCount, setUnreadCount] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const count = await getUnreadMessageCount();
      setUnreadCount(count);
    } catch {
      // 認証前やエラー時は無視
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 30000);
    return () => clearInterval(interval);
  }, [refresh]);

  return { unreadCount, refresh };
}

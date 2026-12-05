'use client';

import { useState, useMemo } from 'react';
import useNotifications from '@/hooks/useNotifications';
import NotificationList from '@/components/notifications/NotificationList';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

type Filter = 'all' | 'unread';

export default function NotificationsPage() {
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead } = useNotifications();
  const [filter, setFilter] = useState<Filter>('all');

  const filtered = useMemo(() => {
    if (filter === 'unread') return notifications.filter(n => !n.isRead);
    return notifications;
  }, [notifications, filter]);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-4 pb-16 sm:pb-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-net-dark">通知</h1>
        {unreadCount > 0 && (
          <Button variant="ghost" size="sm" onClick={markAllAsRead}>
            すべて既読にする
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title={filter === 'unread' ? '未読の通知はありません' : '通知はありません'} />
      ) : (
        <NotificationList notifications={filtered} onMarkAsRead={markAsRead} />
      )}

      {/* 下部固定タブ */}
      <div className="fixed bottom-14 sm:bottom-0 left-0 right-0 sm:left-20 bg-white border-t border-gray-200 z-30 flex">
        {([['all', `すべて (${notifications.length})`], ['unread', `未読 (${unreadCount})`]] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`flex-1 py-2.5 text-sm font-medium transition-colors border-b-2 ${
              filter === key
                ? 'border-court-green text-court-green'
                : 'border-transparent text-gray-500 hover:text-net-gray'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

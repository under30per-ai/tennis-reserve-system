'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Modal from '@/components/ui/Modal';
import type { Member } from '@/types';
import { getMembers, searchMembers } from '@/app/actions/members';

interface MemberPickerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (memberId: string) => void;
  excludeIds: string[];
}

export default function MemberPickerDialog({
  isOpen,
  onClose,
  onSelect,
  excludeIds,
}: MemberPickerDialogProps) {
  const [query, setQuery] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchMembers = useCallback(
    async (searchQuery: string) => {
      setLoading(true);
      try {
        const result = searchQuery.trim()
          ? await searchMembers(searchQuery.trim())
          : await getMembers();
        setMembers(result.filter((m) => m.isActive && !excludeIds.includes(m.id)));
      } catch {
        setMembers([]);
      } finally {
        setLoading(false);
      }
    },
    [excludeIds]
  );

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      fetchMembers('');
    }
  }, [isOpen, fetchMembers]);

  useEffect(() => {
    if (!isOpen) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchMembers(query);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, isOpen, fetchMembers]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="会員を選択" size="md">
      <div className="space-y-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="名前・メールアドレスで検索..."
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-court-green focus:border-transparent"
          autoFocus
        />

        <div className="max-h-[50vh] overflow-y-auto -mx-4 px-4">
          {loading ? (
            <p className="text-sm text-gray-400 text-center py-8">読み込み中...</p>
          ) : members.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">
              {query ? '該当する会員が見つかりません' : '会員がいません'}
            </p>
          ) : (
            <div className="space-y-1">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelect(m.id)}
                  className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-3"
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
                    style={{ backgroundColor: m.avatarColor }}
                  >
                    {m.name.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-net-gray truncate">{m.name}</p>
                    <p className="text-xs text-gray-400 truncate">{m.email}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

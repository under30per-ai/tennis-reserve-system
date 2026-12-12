import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockCookieStore,
  setAuthenticatedUser,
  ADMIN_USER,
  MEMBER_USER,
} from './helpers/mock-auth';
import { memberRow } from './helpers/fixtures';
import { createChainMock } from './helpers/mock-db';

// ── Mocks ─────────────────────────────────────────────

const mockCookieStore = createMockCookieStore();
vi.mock('next/headers', () => ({
  cookies: vi.fn().mockResolvedValue(mockCookieStore),
}));

vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
  unstable_cache: vi.fn().mockImplementation((fn: Function) => fn),
}));

const mockDb = {
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  transaction: vi.fn(),
};
vi.mock('@/db', () => ({ db: mockDb }));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 9 }),
  checkAdminWriteLimit: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/audit-log', () => ({
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/email', () => ({
  sendInvitationEmail: vi.fn().mockResolvedValue(undefined),
  sendTrialConfirmation: vi.fn().mockResolvedValue(undefined),
  sendTrialStatusUpdate: vi.fn().mockResolvedValue(undefined),
}));

// ── Import after mocks ────────────────────────────────

const {
  getMembers,
  getMemberById,
  createMember,
  updateMember,
  deleteMember,
  searchMembers,
  getInvitation,
  acceptInvitation,
  resendInvitation,
  updateOwnProfile,
  getMembersByLevel,
} = await import('@/app/actions/members');

beforeEach(() => {
  mockCookieStore._store.clear();
  vi.clearAllMocks();
});

// ── getMembers ────────────────────────────────────────

describe('getMembers', () => {
  it('throws when not admin', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    await expect(getMembers()).rejects.toThrow('管理者権限が必要です');
  });

  it('returns member list for admin', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.select.mockReturnValue(createChainMock([memberRow()]));
    const result = await getMembers();
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('田中太郎');
  });

  it('returns empty array when no members', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.select.mockReturnValue(createChainMock([]));
    const result = await getMembers();
    expect(result).toHaveLength(0);
  });
});

// ── getMemberById ─────────────────────────────────────

describe('getMemberById', () => {
  it('throws when not authenticated', async () => {
    await expect(getMemberById('m1')).rejects.toThrow('認証が必要です');
  });

  it('throws when member accesses other member', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    await expect(getMemberById('m2')).rejects.toThrow('権限がありません');
  });

  it('returns own member data', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    mockDb.select.mockReturnValue(createChainMock([memberRow()]));
    const result = await getMemberById('m1');
    expect(result).not.toBeNull();
    expect(result!.id).toBe('m1');
  });

  it('returns null when not found', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.select.mockReturnValue(createChainMock([]));
    const result = await getMemberById('m-none');
    expect(result).toBeNull();
  });

  it('admin can access any member', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.select.mockReturnValue(createChainMock([memberRow({ id: 'm2' })]));
    const result = await getMemberById('m2');
    expect(result).not.toBeNull();
  });
});

// ── createMember ──────────────────────────────────────

describe('createMember', () => {
  it('throws when not admin', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    await expect(
      createMember({
        name: 'Test', nameKana: 'テスト', email: 'test@test.com', phone: '',
        level: 'beginner', membershipType: 'regular', joinDate: '2024-01-01',
        isActive: true, notes: '', remainingTransfers: 3,
      })
    ).rejects.toThrow('管理者権限が必要です');
  });

  it('creates member with invite token for admin', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.insert.mockReturnValue(createChainMock([memberRow({ id: 'm-new', isActive: false, password: null })]));
    const result = await createMember({
      name: 'New', nameKana: 'ニュー', email: 'new@test.com', phone: '',
      level: 'beginner', membershipType: 'regular', joinDate: '2024-01-01',
      isActive: true, notes: '', remainingTransfers: 3,
    });
    expect(result.id).toBe('m-new');
  });
});

// ── updateMember ──────────────────────────────────────

describe('updateMember', () => {
  it('throws when not admin', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    await expect(updateMember('m1', { name: 'Updated' })).rejects.toThrow('管理者権限が必要です');
  });

  it('updates member for admin', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.update.mockReturnValue(createChainMock([memberRow({ name: 'Updated' })]));
    const result = await updateMember('m1', { name: 'Updated' });
    expect(result).not.toBeNull();
    expect(result!.name).toBe('Updated');
  });

  it('returns null when member not found', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.update.mockReturnValue(createChainMock([]));
    const result = await updateMember('m-none', { name: 'X' });
    expect(result).toBeNull();
  });
});

// ── deleteMember ──────────────────────────────────────

describe('deleteMember', () => {
  it('throws when not admin', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    await expect(deleteMember('m1')).rejects.toThrow('管理者権限が必要です');
  });

  it('deletes member chat messages and member', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.delete.mockReturnValue(createChainMock([]));
    await deleteMember('m1');
    expect(mockDb.delete).toHaveBeenCalledTimes(2);
  });
});

// ── searchMembers ─────────────────────────────────────

describe('searchMembers', () => {
  it('throws when not admin', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    await expect(searchMembers('田中')).rejects.toThrow('管理者権限が必要です');
  });

  it('returns matching members', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.select.mockReturnValue(createChainMock([memberRow()]));
    const result = await searchMembers('田中');
    expect(result).toHaveLength(1);
  });

  it('returns empty for no match', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.select.mockReturnValue(createChainMock([]));
    const result = await searchMembers('存在しない');
    expect(result).toHaveLength(0);
  });
});

// ── getInvitation ─────────────────────────────────────

describe('getInvitation', () => {
  it('returns error for invalid token', async () => {
    mockDb.select.mockReturnValue(createChainMock([]));
    const result = await getInvitation('bad-token');
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain('無効');
  });

  it('returns error for expired token', async () => {
    mockDb.select.mockReturnValue(createChainMock([
      memberRow({ inviteToken: 'tok', inviteExpiresAt: new Date('2020-01-01T00:00:00Z') }),
    ]));
    const result = await getInvitation('tok');
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain('有効期限');
  });

  it('returns member info for valid token', async () => {
    mockDb.select.mockReturnValue(createChainMock([
      memberRow({ inviteToken: 'tok', inviteExpiresAt: new Date('2099-12-31T00:00:00Z') }),
    ]));
    const result = await getInvitation('tok');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.member.name).toBe('田中太郎');
    }
  });
});

// ── acceptInvitation ──────────────────────────────────

describe('acceptInvitation', () => {
  it('returns error for invalid token', async () => {
    mockDb.select.mockReturnValue(createChainMock([]));
    const result = await acceptInvitation('bad-token', 'Password1');
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain('無効');
  });

  it('returns error for weak password', async () => {
    const result = await acceptInvitation('tok', 'short');
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain('8文字');
  });

  it('succeeds with valid token and password', async () => {
    mockDb.select.mockReturnValue(createChainMock([
      memberRow({ inviteToken: 'tok', inviteExpiresAt: new Date('2099-12-31T00:00:00Z'), password: null }),
    ]));
    mockDb.update.mockReturnValue(createChainMock([]));
    const result = await acceptInvitation('tok', 'Password1');
    expect(result.success).toBe(true);
  });
});

// ── resendInvitation ──────────────────────────────────

describe('resendInvitation', () => {
  it('throws when not admin', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    await expect(resendInvitation('m1')).rejects.toThrow('管理者権限が必要です');
  });

  it('returns error when member not found', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.select.mockReturnValue(createChainMock([]));
    const result = await resendInvitation('m-none');
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain('見つかりません');
  });

  it('returns error when password already set', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.select.mockReturnValue(createChainMock([memberRow()]));
    const result = await resendInvitation('m1');
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error).toContain('設定済み');
  });

  it('succeeds for pending member', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    mockDb.select.mockReturnValue(createChainMock([memberRow({ password: null })]));
    mockDb.update.mockReturnValue(createChainMock([]));
    const result = await resendInvitation('m1');
    expect(result.success).toBe(true);
  });
});

// ── updateOwnProfile ──────────────────────────────────

describe('updateOwnProfile', () => {
  it('throws when not authenticated', async () => {
    await expect(updateOwnProfile({ name: 'X' })).rejects.toThrow('認証が必要です');
  });

  it('throws when admin tries to use it', async () => {
    setAuthenticatedUser(mockCookieStore, ADMIN_USER);
    await expect(updateOwnProfile({ name: 'X' })).rejects.toThrow('会員のみ使用可能です');
  });

  it('updates own profile for member', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    mockDb.update.mockReturnValue(createChainMock([memberRow({ name: 'Updated' })]));
    const result = await updateOwnProfile({ name: 'Updated' });
    expect(result).not.toBeNull();
    expect(result!.name).toBe('Updated');
  });
});

// ── getMembersByLevel ─────────────────────────────────

describe('getMembersByLevel', () => {
  it('throws when not authenticated', async () => {
    await expect(getMembersByLevel('beginner')).rejects.toThrow('認証が必要です');
  });

  it('returns members of given level', async () => {
    setAuthenticatedUser(mockCookieStore, MEMBER_USER);
    mockDb.select.mockReturnValue(createChainMock([
      memberRow({ isActive: true }),
    ]));
    const result = await getMembersByLevel('intermediate');
    expect(result).toHaveLength(1);
  });
});

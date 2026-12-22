import { sql } from '@/lib/db';
import {
  farcasterPlaceholderEmail,
  findOrCreateUserIdForFid,
  resetSavedCastsUserForTests,
  usersRequireEmail,
} from '@/lib/saved-casts-user';

jest.mock('@/lib/db', () => ({ sql: jest.fn() }));

const mockSql = sql as unknown as jest.Mock;
const queryText = (call: unknown[]) => (call[0] as TemplateStringsArray).join('?');

describe('saved casts user lookup', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    resetSavedCastsUserForTests();
  });

  it('uses the existing row without inserting', async () => {
    mockSql.mockResolvedValueOnce([{ id: 'uuid-1' }]);
    await expect(findOrCreateUserIdForFid(123)).resolves.toBe('uuid-1');
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it('inserts by fid alone when the table does not require an email', async () => {
    mockSql
      .mockResolvedValueOnce([]) // no row yet
      .mockResolvedValueOnce([]) // no email column
      .mockResolvedValueOnce([]) // insert
      .mockResolvedValueOnce([{ id: 'uuid-2' }]);
    await expect(findOrCreateUserIdForFid(123, 'homie')).resolves.toBe('uuid-2');
    const insert = mockSql.mock.calls[2];
    expect(queryText(insert)).toContain('INSERT INTO users (fid, username)');
    expect(queryText(insert)).not.toContain('email');
    expect(queryText(insert)).not.toContain('ON CONFLICT (fid)');
    expect(insert).toEqual(expect.arrayContaining([123, 'homie']));
  });

  it('fills a placeholder email when the onboarding table requires one', async () => {
    mockSql
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ is_nullable: 'NO', column_default: null }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 9 }]);
    await expect(findOrCreateUserIdForFid(123)).resolves.toBe(9);
    const insert = mockSql.mock.calls[2];
    expect(queryText(insert)).toContain('INSERT INTO users (fid, username, email)');
    expect(queryText(insert)).not.toContain('ON CONFLICT (fid)');
    expect(insert).toContain(farcasterPlaceholderEmail(123));
  });

  it('treats a nullable email as not required', async () => {
    mockSql.mockResolvedValueOnce([{ is_nullable: 'YES', column_default: null }]);
    await expect(usersRequireEmail()).resolves.toBe(false);
  });

  it('checks the table shape once per instance', async () => {
    mockSql.mockResolvedValueOnce([{ is_nullable: 'NO', column_default: null }]);
    await usersRequireEmail();
    await usersRequireEmail();
    expect(mockSql).toHaveBeenCalledTimes(1);
  });

  it('uses a reserved domain that can never receive mail', () => {
    expect(farcasterPlaceholderEmail(42)).toBe('fid-42@farcaster.homiehouse.invalid');
  });
});

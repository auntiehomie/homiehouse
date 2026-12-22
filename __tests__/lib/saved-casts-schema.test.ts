import { sql } from '@/lib/db';
import {
  createSavedCastTables,
  ensureSavedCastTables,
  isMissingTableError,
  resetSavedCastTablesForTests,
  savedCastTableStatements,
  userIdColumnType,
} from '@/lib/saved-casts-schema';

jest.mock('@/lib/db', () => {
  const tag = jest.fn();
  return { sql: Object.assign(tag, { query: jest.fn(async (_text: string) => []) }) };
});

const mockSql = sql as unknown as jest.Mock & { query: jest.Mock };

describe('saved casts schema', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetSavedCastTablesForTests();
  });

  it.each([
    ['uuid', 'UUID'],
    ['integer', 'INTEGER'],
    ['bigint', 'BIGINT'],
  ])('matches user_id to a users.id of type %s', (dataType, expected) => {
    expect(userIdColumnType(dataType)).toBe(expected);
  });

  it('refuses an unknown users.id type rather than guess', () => {
    expect(() => userIdColumnType('text')).toThrow('Unsupported users.id type');
    expect(() => userIdColumnType(undefined)).toThrow('missing');
  });

  it('uses the users.id type for both foreign keys', () => {
    const [savedCasts, castNotes] = savedCastTableStatements('INTEGER');
    expect(savedCasts).toContain('user_id INTEGER NOT NULL REFERENCES users(id)');
    expect(castNotes).toContain('user_id INTEGER NOT NULL REFERENCES users(id)');
    expect(castNotes).toContain('REFERENCES saved_casts(id)');
  });

  it('creates users first, then saved_casts and cast_notes', async () => {
    mockSql.mockResolvedValueOnce([{ data_type: 'uuid' }]);
    await createSavedCastTables();
    const statements = mockSql.query.mock.calls.map((call: unknown[]) => String(call[0]));
    expect(statements[0]).toContain('CREATE TABLE IF NOT EXISTS users');
    expect(statements[1]).toContain('CREATE TABLE IF NOT EXISTS saved_casts');
    expect(statements[1]).toContain('user_id UUID');
    expect(statements[2]).toContain('CREATE TABLE IF NOT EXISTS cast_notes');
  });

  it('checks once per instance and retries after a failure', async () => {
    mockSql.mockRejectedValueOnce(new Error('offline'));
    await expect(ensureSavedCastTables()).rejects.toThrow('offline');
    mockSql.mockResolvedValueOnce([{ data_type: 'uuid' }]);
    await ensureSavedCastTables();
    await ensureSavedCastTables();
    expect(mockSql).toHaveBeenCalledTimes(2);
  });

  it('recognizes a missing table error', () => {
    expect(isMissingTableError({ code: '42P01' })).toBe(true);
    expect(isMissingTableError(new Error('other'))).toBe(false);
    expect(isMissingTableError(null)).toBe(false);
  });
});

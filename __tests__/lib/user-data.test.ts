import { execSync } from 'node:child_process';
import { NOT_PERSONAL, USER_DATA, deleteUserData, exportUserData } from '@/lib/user-data';
import { memoryCommand } from '@/lib/agent-memory-command';

describe('user data coverage', () => {
  it('accounts for every table the app creates', () => {
    const out = execSync(
      String.raw`grep -rhoE "CREATE TABLE (IF NOT EXISTS )?[a-z_0-9]+" src`,
      { cwd: process.cwd(), encoding: 'utf8' },
    );
    const tables = new Set(out.split('\n').filter(Boolean).map(line => line.trim().split(/\s+/).pop()!));
    const covered = new Set([...USER_DATA.map(entry => entry.table), ...NOT_PERSONAL]);
    const missing = [...tables].filter(table => !covered.has(table));
    // A new table keyed by fid must be added to USER_DATA (export + delete) or NOT_PERSONAL.
    expect(missing).toEqual([]);
  });
});

function fakeDb(existing: string[], failOn: string[] = []) {
  const calls: string[] = [];
  const query = jest.fn(async (text: string, params: unknown[]) => {
    calls.push(text);
    if (text.startsWith('SELECT to_regclass')) {
      const name = String(params[0]).replace('public.', '');
      return { rows: [{ name: existing.includes(name) ? name : null }] };
    }
    const table = text.match(/FROM (\w+)/)?.[1] ?? '';
    if (failOn.includes(table)) throw new Error('boom');
    if (text.startsWith('SELECT *')) {
      return { rows: [{ id: 1, fid: 7, session_id: 'secret', embedding: [0.1], note: 'hi' }] };
    }
    return { rows: [], rowCount: 2 };
  });
  return { query, calls };
}

describe('exportUserData', () => {
  it('exports existing tables and leaves secrets out', async () => {
    const { query } = fakeDb(['sessions', 'learning_progress']);
    const data = await exportUserData(query, 7);
    expect(Object.keys(data).sort()).toEqual(['learning_progress', 'sessions']);
    expect(data.sessions.rows[0]).not.toHaveProperty('session_id');
    expect(data.learning_progress.rows[0]).toHaveProperty('note', 'hi');
  });
});

describe('deleteUserData', () => {
  it('deletes only deletable tables, users last, and never touches balances', async () => {
    const all = USER_DATA.map(entry => entry.table);
    const { query, calls } = fakeDb(all);
    const { removed, failed } = await deleteUserData(query, 7);
    const deletes = calls.filter(sql => sql.startsWith('DELETE'));
    expect(deletes.at(-1)).toMatch(/^DELETE FROM users /);
    expect(deletes.some(sql => /hh2_|pro_subscribers|hh2_purchases/.test(sql))).toBe(false);
    expect(failed).toEqual([]);
    expect(removed.agent_user_memory).toBe(2);
  });

  it('keeps going when one table fails and reports it', async () => {
    const { query } = fakeDb(['sessions', 'users', 'saved_casts'], ['saved_casts']);
    const { removed, failed } = await deleteUserData(query, 7);
    expect(failed).toEqual(['saved_casts']);
    expect(removed).toHaveProperty('users');
  });
});

describe('memoryCommand', () => {
  it('recognizes short explicit commands only', () => {
    expect(memoryCommand('forget me')).toBe('forget');
    expect(memoryCommand('Please forget me!')).toBe('forget');
    expect(memoryCommand('remember me')).toBe('remember');
    expect(memoryCommand('do you remember me from last week?')).toBeNull();
    expect(memoryCommand('how do I forget me a seed phrase')).toBeNull();
  });
});

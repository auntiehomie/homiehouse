import { NextRequest } from 'next/server';
import { POST } from '@/app/api/csp-report/route';

const report = (body: string) =>
  new NextRequest('http://localhost/api/csp-report', {
    method: 'POST',
    headers: { 'content-type': 'application/csp-report' },
    body,
  });

describe('/api/csp-report', () => {
  beforeEach(() => jest.spyOn(console, 'log').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('accepts a violation report with an empty 204', async () => {
    const response = await POST(
      report(JSON.stringify({ 'csp-report': { 'blocked-uri': 'https://example.com/x.js', 'violated-directive': 'script-src' } })),
    );
    expect(response.status).toBe(204);
    await expect(response.text()).resolves.toBe('');
  });

  it('accepts a body that is not JSON', async () => {
    const response = await POST(report('not json'));
    expect(response.status).toBe(204);
  });
});

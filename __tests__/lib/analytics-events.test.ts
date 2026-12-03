import { track } from '@vercel/analytics';
import { sanitizeProps, trackEvent } from '@/lib/analytics-events';

jest.mock('@vercel/analytics', () => ({ track: jest.fn() }));

it('keeps only short primitive values', () => {
  expect(sanitizeProps({ a: 'x'.repeat(100), b: 2, c: true, d: null, e: undefined, f: { nested: 1 }, g: NaN }))
    .toEqual({ a: 'x'.repeat(64), b: 2, c: true, d: null });
});

it('does nothing on the server and never throws in the browser', () => {
  trackEvent('sign_in', { method: 'wallet' });
  expect(track).not.toHaveBeenCalled();

  (global as any).window = {};
  (track as jest.Mock).mockImplementationOnce(() => { throw new Error('blocked'); });
  expect(() => trackEvent('cast_posted', { kind: 'cast' })).not.toThrow();
  trackEvent('quiz_passed', { score: 80 });
  expect(track).toHaveBeenLastCalledWith('quiz_passed', { score: 80 });
  delete (global as any).window;
});

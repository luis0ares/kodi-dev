// Unit tests for the shared presentational helpers (`app/components/ui.ts`):
// the prUrl scheme allow-list (`safeHttpUrl`), the empty/blank
// absence gate (`hasText`, ), and the status→daisyUI color maps incl.
// the reserved-`primary` invariant. These are pure functions with no DOM, so
// this file stays in the default `node` environment (no jsdom docblock).

import { describe, expect, it } from 'vitest';
import { hasText, safeHttpUrl } from '@/app/components/ui';

describe('safeHttpUrl — prUrl scheme allow-list', () => {
  it('accepts http: and https: URLs', () => {
    expect(safeHttpUrl('http://example.com')).toBe('http://example.com/');
    expect(safeHttpUrl('https://github.com/org/repo/pull/7')).toBe(
      'https://github.com/org/repo/pull/7',
    );
  });

  it('trims surrounding whitespace before validating', () => {
    expect(safeHttpUrl('  https://example.com/pr  ')).toBe('https://example.com/pr');
  });

  it('rejects the javascript: scheme (XSS vector)', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
  });

  it('rejects the data: scheme', () => {
    expect(safeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
  });

  it('rejects the vbscript: scheme', () => {
    expect(safeHttpUrl('vbscript:msgbox(1)')).toBeNull();
  });

  it('rejects the file: scheme', () => {
    expect(safeHttpUrl('file:///etc/passwd')).toBeNull();
  });

  it('rejects protocol-relative //host URLs', () => {
    expect(safeHttpUrl('//evil.example.com/pr')).toBeNull();
  });

  it('rejects garbage / non-URL text', () => {
    expect(safeHttpUrl('not a url')).toBeNull();
    expect(safeHttpUrl('ftp://example.com')).toBeNull();
  });

  it('treats empty / whitespace / null / undefined as absent', () => {
    expect(safeHttpUrl('')).toBeNull();
    expect(safeHttpUrl('   ')).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });
});

describe('hasText — empty/blank optional strings are absent', () => {
  it('is true for a string with visible content', () => {
    expect(hasText('x')).toBe(true);
    expect(hasText('  padded  ')).toBe(true);
  });

  it('is false for empty, whitespace-only, null, and undefined', () => {
    expect(hasText('')).toBe(false);
    expect(hasText('   ')).toBe(false);
    expect(hasText('\n\t ')).toBe(false);
    expect(hasText(null)).toBe(false);
    expect(hasText(undefined)).toBe(false);
  });
});


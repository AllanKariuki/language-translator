import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, listenUrl, translate } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('translate', () => {
  it('posts the right JSON to /api/translate', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ translation: 'Habari.', source_lang: 'eng_Latn', target_lang: 'swh_Latn' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await translate('Hello.', 'eng_Latn', 'swh_Latn');

    expect(fetchMock).toHaveBeenCalledWith('/api/translate', {
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
      body: JSON.stringify({ text: 'Hello.', source_lang: 'eng_Latn', target_lang: 'swh_Latn' }),
    });
    expect(res.translation).toBe('Habari.');
  });

  it('throws ApiError with a string detail message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ detail: 'Unsupported language' }, 422)),
    );

    const err = await translate('Hi', 'xx_Latn', 'swh_Latn').catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(422);
    expect(err.detail).toBe('Unsupported language');
  });

  it('joins list detail messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ detail: [{ msg: 'field required' }, { msg: 'value error' }] }, 422),
        ),
    );

    const err = await translate('', 'eng_Latn', 'swh_Latn').catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(422);
    expect(err.detail).toContain('field required');
    expect(err.detail).toContain('value error');
  });

  it('throws ApiError with status 0 on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const err = await translate('Hello', 'eng_Latn', 'swh_Latn').catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
    expect(err.detail).toBe('Cannot reach the translation server');
  });
});

describe('listenUrl', () => {
  it('builds a ws URL on the current host for the relative base', () => {
    expect(listenUrl('auto', 'swh_Latn')).toBe(
      `ws://${location.host}/api/listen?source_lang=auto&target_lang=swh_Latn`,
    );
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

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

const LANGUAGES = { eng_Latn: 'English', swh_Latn: 'Swahili' };
const HEALTH = { status: 'ok', backend: 'hf', model: 'fake' };
const TRANSLATION = { translation: 'Habari.', source_lang: 'eng_Latn', target_lang: 'swh_Latn' };

function mockFetch() {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const key = String(url);
    if (key === '/api/languages') return jsonResponse(LANGUAGES);
    if (key === '/api/health') return jsonResponse(HEALTH);
    if (key === '/api/translate') return jsonResponse(TRANSLATION);
    if (key === '/api/feedback') return jsonResponse({ id: 1 });
    return jsonResponse({ detail: 'Not found' }, 404);
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('App', () => {
  it('renders and shows the Online badge', async () => {
    mockFetch();

    render(<App />);

    expect(await screen.findByText(/Online/)).toBeInTheDocument();
    expect(screen.getByText('English ⇄ Kiswahili')).toBeInTheDocument();
  });

  it('shows the Offline badge when health fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/languages') return jsonResponse(LANGUAGES);
        if (url === '/api/health') throw new TypeError('Failed to fetch');
        return jsonResponse({ detail: 'Not found' }, 404);
      }),
    );

    render(<App />);

    expect(await screen.findByText('Offline')).toBeInTheDocument();
  });

  it('shows the translation after a translate flow', async () => {
    mockFetch();

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Online/);
    await user.type(screen.getByLabelText('Text to translate'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Translate' }));

    expect(await screen.findByText('Habari.')).toBeInTheDocument();
  });

  it('shows a 422 error in an alert', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/languages') return jsonResponse(LANGUAGES);
        if (url === '/api/health') return jsonResponse(HEALTH);
        if (url === '/api/translate') return jsonResponse({ detail: 'Unsupported language' }, 422);
        return jsonResponse({ detail: 'Not found' }, 404);
      }),
    );

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Online/);
    await user.type(screen.getByLabelText('Text to translate'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Translate' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Unsupported language');
  });

  it('swap flips the direction and swaps the texts', async () => {
    mockFetch();

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Online/);
    await user.type(screen.getByLabelText('Text to translate'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Translate' }));
    await screen.findByText('Habari.');

    expect(screen.getByText('English → Swahili')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Swap languages' }));

    expect(screen.getByText('Swahili → English')).toBeInTheDocument();
    expect(screen.getByLabelText('Text to translate')).toHaveValue('Habari.');
    expect(screen.getByLabelText('Translation')).toHaveTextContent('Hello');
  });

  it('posts rating "up" with the stored source and translation', async () => {
    const fetchMock = mockFetch();

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Online/);
    await user.type(screen.getByLabelText('Text to translate'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Translate' }));
    await screen.findByText('Habari.');

    await user.click(screen.getByRole('button', { name: 'Good translation' }));

    await screen.findByText('Thanks — feedback saved.');
    const feedbackCall = fetchMock.mock.calls.find((c) => String(c[0]) === '/api/feedback');
    expect(feedbackCall).toBeDefined();
    expect(JSON.parse(feedbackCall![1]!.body as string)).toEqual({
      source_text: 'Hello',
      source_lang: 'eng_Latn',
      target_lang: 'swh_Latn',
      translation: 'Habari.',
      rating: 'up',
    });
  });

  it('posts a correction', async () => {
    const fetchMock = mockFetch();

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Online/);
    await user.type(screen.getByLabelText('Text to translate'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Translate' }));
    await screen.findByText('Habari.');

    await user.type(screen.getByLabelText('Suggest a better translation'), 'Habari yako');
    await user.click(screen.getByRole('button', { name: 'Submit correction' }));

    await screen.findByText('Thanks — feedback saved.');
    const feedbackCall = fetchMock.mock.calls.find((c) => String(c[0]) === '/api/feedback');
    expect(feedbackCall).toBeDefined();
    expect(JSON.parse(feedbackCall![1]!.body as string)).toEqual({
      source_text: 'Hello',
      source_lang: 'eng_Latn',
      target_lang: 'swh_Latn',
      translation: 'Habari.',
      correction: 'Habari yako',
    });
  });
});

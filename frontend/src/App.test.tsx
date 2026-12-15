import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

beforeEach(() => {
  window.location.hash = '#/translate';
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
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
    window.location.hash = '';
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

    expect(screen.getByRole('button', { name: /From English/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /To Swahili/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Swap languages' }));

    expect(screen.getByRole('button', { name: /From Swahili/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /To English/ })).toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: 'Submit' }));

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

  it('landing page leads to the translator', async () => {
    window.location.hash = '';
    mockFetch();

    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole('heading', { name: /Translate English and Kiswahili/ })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /Start translating/ }));

    expect(await screen.findByLabelText('Text to translate')).toBeInTheDocument();
  });

  describe('language picker', () => {
    async function openFrom() {
      mockFetch();
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText(/Online/);
      const pill = screen.getByRole('button', { name: /From English/ });
      await user.click(pill);
      return { user, pill, dialog: screen.getByRole('dialog') };
    }

    it('opens, filters, and closes on Escape returning focus to the pill', async () => {
      const { user, pill, dialog } = await openFrom();

      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(dialog).toHaveAccessibleName('Translate from');

      await user.type(screen.getByLabelText('Search languages'), 'swa');
      expect(within(dialog).getByRole('button', { name: /Swahili/ })).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: /English/ })).not.toBeInTheDocument();

      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(pill).toHaveFocus();
    });

    it('closes on backdrop click', async () => {
      const { user, dialog } = await openFrom();
      await user.click(dialog.parentElement!);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('choosing the other side language swaps the two', async () => {
      const { user, dialog } = await openFrom();
      await user.click(within(dialog).getByRole('button', { name: /Swahili/ }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /From Swahili/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /To English/ })).toBeInTheDocument();
    });

    it('choosing a new language updates the pill', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (url === '/api/languages') return jsonResponse({ ...LANGUAGES, kik_Latn: 'Kikuyu2' });
          if (url === '/api/health') return jsonResponse(HEALTH);
          return jsonResponse({ detail: 'Not found' }, 404);
        }),
      );
      const user = userEvent.setup();
      render(<App />);
      await screen.findByText(/Online/);
      await user.click(screen.getByRole('button', { name: /To Swahili/ }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Kikuyu2/ }));

      expect(screen.getByRole('button', { name: /To Kikuyu2/ })).toBeInTheDocument();
    });

    it('coming soon languages are not selectable', async () => {
      const { dialog } = await openFrom();
      expect(within(dialog).getByText('Dholuo')).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: /Dholuo/ })).not.toBeInTheDocument();
    });
  });
});

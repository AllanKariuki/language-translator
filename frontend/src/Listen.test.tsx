import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

class FakeSocket {
  static instances: FakeSocket[] = [];
  static OPEN = 1;
  binaryType = '';
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  sent: unknown[] = [];
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send(d: unknown) {
    this.sent.push(d);
  }
  close() {}
}

class FakeAudioContext {
  audioWorklet = { addModule: vi.fn().mockResolvedValue(undefined) };
  createMediaStreamSource() {
    return { connect() {} };
  }
  close = vi.fn().mockResolvedValue(undefined);
}

class FakeWorkletNode {
  port = { onmessage: null };
}

beforeEach(() => {
  window.location.hash = '#/listen';
  FakeSocket.instances = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('AudioWorkletNode', FakeWorkletNode);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () =>
        url === '/api/languages'
          ? { eng_Latn: 'English', swh_Latn: 'Swahili' }
          : { status: 'ok', backend: 'hf', model: 'fake' },
    })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
});

function mockMic(impl: () => Promise<unknown>) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(impl) },
  });
}

describe('Listen', () => {
  it('shows a translated phrase from the socket', async () => {
    mockMic(async () => ({ getTracks: () => [{ stop() {} }] }));
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Start listening' }));
    await screen.findByRole('button', { name: 'Stop' });
    const ws = FakeSocket.instances[0];
    expect(ws.url).toContain('source_lang=auto&target_lang=swh_Latn');

    act(() => {
      ws.onopen?.();
      ws.onmessage?.({
        data: JSON.stringify({
          type: 'phrase',
          source_text: 'hello',
          source_lang: 'eng_Latn',
          translation: 'habari',
          target_lang: 'swh_Latn',
        }),
      });
    });

    expect(await screen.findByText('habari')).toBeInTheDocument();
  });

  it('shows an error when the microphone is denied', async () => {
    mockMic(() => Promise.reject(new Error('denied')));
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Start listening' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Microphone access was denied');
  });
});

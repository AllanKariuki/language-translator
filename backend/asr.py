"""Speech recognition for Listen mode: faster-whisper plus an energy-based phrase segmenter.

Usage:
    from backend.asr import Transcriber

    asr = Transcriber("large-v3-turbo")
    text, lang = asr.transcribe(audio_float32_16khz, "auto")
"""
import threading

import numpy as np

WHISPER_CODES = {"eng_Latn": "en", "swh_Latn": "sw"}


class Transcriber:
    def __init__(self, model_name="large-v3-turbo"):
        self.model_name = model_name
        self._lock = threading.Lock()
        self._load()

    def _load(self):
        from faster_whisper import WhisperModel

        from backend.engine import get_device

        # CTranslate2's MPS backend is ~8x faster than CPU for turbo on Apple Silicon; int8 resolves to float16 there.
        self.model = WhisperModel(self.model_name, device=get_device(), compute_type="int8")

    def transcribe(self, audio, src):
        """audio: float32 mono 16 kHz in [-1, 1]; src: "auto" or a LANGUAGES key. Returns (text, nllb_code | None)."""
        with self._lock:
            segments, info = self.model.transcribe(
                audio,
                language=None if src == "auto" else WHISPER_CODES[src],
                vad_filter=True,
                beam_size=1,
            )
            text = " ".join(s.text.strip() for s in segments).strip()
        if src != "auto":
            return text, src
        by_whisper = {v: k for k, v in WHISPER_CODES.items()}
        return text, by_whisper.get(info.language)


class Segmenter:
    def __init__(self, rate=16000, silence_ms=600, max_s=15, min_speech_ms=300, threshold=0.01):
        self.frame = rate * 30 // 1000
        self.silence_ms = silence_ms
        self.max_samples = rate * max_s
        self.min_speech_ms = min_speech_ms
        self.threshold = threshold
        self.lead = 300 // 30  # frames of leading audio kept while waiting for speech
        self._left = b""
        self._pending = np.zeros(0, dtype=np.float32)  # not yet a full frame
        self._frames = []
        self._speech_ms = 0
        self._silence_ms = 0

    def _reset(self):
        self._frames = []
        self._speech_ms = 0
        self._silence_ms = 0

    def _emit(self):
        phrase = np.concatenate(self._frames) if self._speech_ms >= self.min_speech_ms else None
        self._reset()
        return phrase

    def feed(self, data):
        data = self._left + data
        n = len(data) // 2 * 2
        self._left = data[n:]
        samples = np.frombuffer(data[:n], dtype="<i2").astype(np.float32) / 32768
        buf = np.concatenate([self._pending, samples])
        out = []
        for i in range(0, len(buf) // self.frame * self.frame, self.frame):
            frame = buf[i : i + self.frame]
            # shortcut: RMS energy threshold; noisy rooms fall back to max_s cuts. Upgrade to faster_whisper.vad.get_speech_timestamps if cuts are bad.
            if float(np.sqrt(np.mean(frame**2))) >= self.threshold:
                self._speech_ms += 30
                self._silence_ms = 0
            else:
                self._silence_ms += 30
            self._frames.append(frame)
            if self._speech_ms == 0:
                self._frames = self._frames[-self.lead :]
                continue
            total = sum(len(f) for f in self._frames)
            if self._silence_ms >= self.silence_ms or total >= self.max_samples:
                phrase = self._emit()
                if phrase is not None:
                    out.append(phrase)
        self._pending = buf[len(buf) // self.frame * self.frame :]
        return out

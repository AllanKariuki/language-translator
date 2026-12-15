import numpy as np
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend.api import create_app
from backend.asr import Segmenter, Transcriber
from backend.feedback import FeedbackStore
from tests.test_api import FakeTranslator

RATE = 16000


def tone(seconds):
    t = np.arange(int(RATE * seconds)) / RATE
    return (0.3 * np.sin(2 * np.pi * 440 * t) * 32767).astype("<i2").tobytes()


def silence(seconds):
    return bytes(int(RATE * seconds) * 2)


def feed_chunks(data, size):
    seg = Segmenter()
    out = []
    for i in range(0, len(data), size):
        out += seg.feed(data[i : i + size])
    return out


def test_silence_yields_nothing_and_buffer_stays_small():
    seg = Segmenter()
    assert seg.feed(silence(10)) == []
    assert sum(len(f) for f in seg._frames) <= RATE * 0.4


def test_tone_then_silence_yields_one_phrase():
    phrases = Segmenter().feed(tone(1) + silence(0.7))
    assert len(phrases) == 1
    assert phrases[0].dtype == np.float32
    assert len(phrases[0]) >= RATE


def test_long_tone_is_cut():
    assert len(Segmenter().feed(tone(16))) == 1


def test_odd_sized_chunks_match():
    data = tone(1) + silence(0.7)
    whole = Segmenter().feed(data)
    chunked = feed_chunks(data, 1001)
    assert len(chunked) == len(whole) == 1
    assert np.array_equal(chunked[0], whole[0])


class FakeTranscriber(Transcriber):
    def __init__(self, result):
        self.result = result
        super().__init__("fake")

    def _load(self):
        pass

    def transcribe(self, audio, src):
        return self.result


def connect(result, target="swh_Latn"):
    app = create_app(
        translator=FakeTranslator(),
        store=FeedbackStore(":memory:"),
        transcriber=FakeTranscriber(result),
    )
    return TestClient(app).websocket_connect(f"/listen?source_lang=auto&target_lang={target}")


def phrase_for(result):
    with connect(result) as ws:
        ws.send_bytes(tone(1) + silence(0.7))
        return ws.receive_json()


def test_phrase_is_translated():
    assert phrase_for(("hello", "eng_Latn")) == {
        "type": "phrase",
        "source_text": "hello",
        "source_lang": "eng_Latn",
        "translation": "<hello>",
        "target_lang": "swh_Latn",
    }


def test_same_language_passes_through():
    assert phrase_for(("habari", "swh_Latn"))["translation"] == "habari"


def test_unsupported_detected_language_has_empty_translation():
    assert phrase_for(("bonjour", None))["translation"] == ""


def test_bad_target_closes_socket():
    with pytest.raises(WebSocketDisconnect):
        with connect(("hello", "eng_Latn"), target="xx_Latn") as ws:
            ws.receive_json()

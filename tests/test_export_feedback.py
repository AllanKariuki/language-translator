import json
import sys

from scripts import export_feedback
from scripts.export_feedback import export_pairs
from backend.feedback import FeedbackStore

EN, SW = "eng_Latn", "swh_Latn"


def make_db(tmp_path, rows):
    path = str(tmp_path / "f.db")
    store = FeedbackStore(path)
    for row in rows:
        store.add(*row[:4], **row[4])
    store.close()
    return path


def test_correction_en_sw(tmp_path):
    db = make_db(tmp_path, [(EN, SW, "Hello there.", "Habari.", {"correction": " Hujambo hapo. "})])
    assert export_pairs(db) == [{"translation": {"en": "Hello there.", "sw": "Hujambo hapo."}}]


def test_correction_sw_en(tmp_path):
    db = make_db(tmp_path, [(SW, EN, "Hujambo hapo.", "Hi.", {"correction": "Hello there."})])
    assert export_pairs(db) == [{"translation": {"en": "Hello there.", "sw": "Hujambo hapo."}}]


def test_thumbs_up_only_with_include_up(tmp_path):
    db = make_db(tmp_path, [(EN, SW, "Good morning.", "Habari za asubuhi.", {"rating": "up"})])
    assert export_pairs(db) == []
    assert export_pairs(db, include_up=True) == [
        {"translation": {"en": "Good morning.", "sw": "Habari za asubuhi."}}
    ]


def test_thumbs_down_without_correction_skipped(tmp_path):
    db = make_db(tmp_path, [(EN, SW, "Good morning.", "Bad.", {"rating": "down"})])
    assert export_pairs(db, include_up=True) == []


def test_holdout_overlap_dropped(tmp_path):
    db = make_db(tmp_path, [
        (EN, SW, "Hello there.", "x", {"correction": "Hujambo hapo."}),
        (EN, SW, "Thank you very much.", "x", {"correction": "Asante sana."}),
    ])
    assert len(export_pairs(db)) == 2
    by_en = export_pairs(db, holdout=[{"en": " HELLO there. ", "sw": "other"}])
    assert [p["translation"]["en"] for p in by_en] == ["Thank you very much."]
    by_sw = export_pairs(db, holdout=[{"en": "other", "sw": "asante sana."}])
    assert [p["translation"]["en"] for p in by_sw] == ["Hello there."]


def test_duplicates_collapsed(tmp_path):
    row = (EN, SW, "Hello there.", "x", {"correction": "Hujambo hapo."})
    assert len(export_pairs(make_db(tmp_path, [row, row]))) == 1


def test_empty_db(tmp_path):
    assert export_pairs(make_db(tmp_path, [])) == []


def test_cli_writes_jsonl(tmp_path, monkeypatch):
    db = make_db(tmp_path, [(EN, SW, "Hello there.", "x", {"correction": "Hujambo hapo."})])
    out = tmp_path / "sub" / "out.jsonl"
    monkeypatch.setattr(sys, "argv", ["export_feedback.py", "--db", db, "--data", str(tmp_path / "nope"),
                                      "--out", str(out)])
    export_feedback.main()
    lines = out.read_text(encoding="utf-8").splitlines()
    assert [json.loads(l) for l in lines] == [{"translation": {"en": "Hello there.", "sw": "Hujambo hapo."}}]

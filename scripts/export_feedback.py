"""Export user corrections from feedback.db as reviewable training pairs.

Corrections come from untrusted users: review and edit the JSONL before training.
Pairs already in the validation/test splits are dropped so evaluation stays clean.

Usage: python -m scripts.export_feedback [--db feedback.db] [--data data/en-sw]
                                 [--out data/feedback.jsonl] [--include-up]

Then: python -m training.train --extra-data data/feedback.jsonl
"""
import argparse
import json
import os
import sqlite3
import sys

from datasets import Dataset, load_from_disk

from training.prepare_data import clean

LANGS = {"eng_Latn": "en", "swh_Latn": "sw"}


def export_pairs(db_path, holdout=None, include_up=False):
    """Return [{"translation": {"en", "sw"}}] built from feedback rows."""
    conn = sqlite3.connect(db_path)
    try:
        rows = conn.execute(
            "SELECT source_lang, target_lang, source_text, model_output, rating, correction "
            "FROM feedback ORDER BY id"
        ).fetchall()
    finally:
        conn.close()

    pairs = []
    for src_lang, tgt_lang, source, output, rating, correction in rows:
        if src_lang not in LANGS or tgt_lang not in LANGS or src_lang == tgt_lang:
            continue
        if correction is not None:
            target = correction
        elif include_up and rating == "up":
            target = output
        else:
            continue
        pairs.append({"translation": {LANGS[src_lang]: source.strip(), LANGS[tgt_lang]: target.strip()}})
    if not pairs:
        return []

    pairs = list(clean(Dataset.from_list(pairs), 256, 3.0))
    if holdout is not None:
        seen = {(side, h[side].strip().lower()) for h in holdout for side in ("en", "sw")}
        pairs = [p for p in pairs
                 if not any((s, p["translation"][s].lower()) in seen for s in ("en", "sw"))]
    return pairs


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", default="feedback.db")
    parser.add_argument("--data", default="data/en-sw", help="dataset dir; validation+test are excluded")
    parser.add_argument("--out", default="data/feedback.jsonl")
    parser.add_argument("--include-up", action="store_true", help="also export thumbs-up outputs as pairs")
    args = parser.parse_args()

    if not os.path.exists(args.db):
        sys.exit(f"error: feedback db not found: {args.db}")

    holdout = None
    if os.path.isdir(args.data):
        ds = load_from_disk(args.data)
        holdout = [t for split in ("validation", "test") for t in ds[split]["translation"]]
    else:
        print(f"warning: {args.data} not found; not checking for eval leakage")

    candidates = len(export_pairs(args.db, include_up=args.include_up))
    pairs = export_pairs(args.db, holdout, args.include_up)

    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        for p in pairs:
            f.write(json.dumps(p, ensure_ascii=False) + "\n")
    print(f"Exported {len(pairs)} pairs to {args.out} "
          f"({candidates - len(pairs)} dropped as holdout overlap; "
          f"filtered/duplicate rows are not counted)")
    print("Review the file before training: corrections are untrusted.")


if __name__ == "__main__":
    main()

# Language Translator — English ⇄ Kiswahili (extensible to local languages)

Live text translation by fine-tuning **NLLB-200 (distilled, 600M)** on English–Swahili parallel data. Runs on Apple Silicon (MPS).

## Why NLLB-200

- Pretrained on 200 languages, already strong at Swahili (`swh_Latn`).
- Crucially for the roadmap: it already includes many East African languages — Kikuyu (`kik_Latn`), Luo (`luo_Latn`), Kamba (`kam_Latn`), Luganda (`lug_Latn`), Somali (`som_Latn`), Amharic (`amh_Ethi`) — so adding a new local language pair is mostly a data problem, not a modeling problem. Same scripts, different language codes.
- The 600M distilled variant fine-tunes comfortably on an M-series Mac.

## Datasets

| Dataset | Use | Size (en–sw) |
|---|---|---|
| `Rogendo/English-Swahili-Sentence-Pairs` | Train + validation + test | ~210k pairs |

`training/prepare_data.py` cleans this corpus and carves it into 96% train / 2% validation / 2% test. Evaluation runs on the held-out test split.

> Note: many tutorials point to `Helsinki-NLP/opus-100` for en-sw, but that dataset does **not** actually include Swahili. FLORES-200 is the standard MT benchmark but is currently gated / script-based on the Hub and awkward to load, so we evaluate on a held-out split instead. You can add FLORES later once you've accepted its terms on Hugging Face.

For expansion later: OPUS (CCMatrix, ParaCrawl), Tatoeba, and Masakhane community corpora (e.g. LAFAND-MT) for other African languages.

## Quickstart

```bash
python -m venv myenv && source myenv/bin/activate
pip install -r requirements.txt

# 1. Download + clean data
python -m training.prepare_data

# 2. Fine-tune (start small; scale up with --max-samples)
python -m training.train --max-samples 100000 --epochs 1

# 3. Live translation REPL
python -m scripts.translate                # uses your fine-tuned model
python -m scripts.translate --base         # or the base NLLB model, no training needed

# 4. Benchmark (BLEU + chrF) on the held-out test split
python -m training.evaluate --base --limit 200   # baseline to beat
python -m training.evaluate
```

## Web demo and API

Convert the fine-tuned model to CTranslate2 int8 (much faster on CPU):

```bash
python -m scripts.convert_ct2
```

Run the Gradio demo (self-contained, no server needed):

```bash
python -m backend.app
```

Run the FastAPI service:

```bash
uvicorn backend.api:app --host 0.0.0.0 --port 8000
```

Translate:

```bash
curl -X POST http://localhost:8000/translate \
  -H "Content-Type: application/json" \
  -d '{"text": "Hello, how are you?", "source_lang": "eng_Latn", "target_lang": "swh_Latn"}'
```

Send feedback:

```bash
curl -X POST http://localhost:8000/feedback \
  -H "Content-Type: application/json" \
  -d '{"source_text": "Hello.", "source_lang": "eng_Latn", "target_lang": "swh_Latn", "translation": "Habari.", "rating": "up"}'
```

### Feedback → training data

```bash
python -m scripts.export_feedback            # writes data/feedback.jsonl
# review and edit the JSONL: corrections come from untrusted users
python -m training.train --extra-data data/feedback.jsonl --max-samples 20000
python -m training.evaluate --limit 200       # ship only if it beats the current scores
```

Run tests:

```bash
python -m pytest
```

### Deploying the demo to Hugging Face Spaces

1. Convert the model and upload the `models/nllb-en-sw-ct2` directory to a Hugging Face model repo.
2. Create a Gradio Space and add the `backend/` directory and `requirements.txt`.
3. Spaces runs a root `app.py` as a script, so `from backend...` imports fail without an entrypoint. Add a one-line root `app.py`: `from backend.app import main; main()` (`backend/app.py` defines `main()` and calls it under `__main__`).
4. Point the model path at the uploaded repo (via `--model` or the default in `backend/app.py`) and commit.

## React frontend

A Vite + React + TypeScript frontend lives in `frontend/` and talks to the FastAPI service.

Start the backend (if not already running):

```bash
uvicorn backend.api:app --host 0.0.0.0 --port 8000
```

Then run the dev server:

```bash
cd frontend
pnpm install
pnpm run dev
```

Open http://localhost:5173. It shows a landing page; the translator is at `http://localhost:5173/#/translate`. In development, Vite proxies `/api` requests to `http://localhost:8000` (see `frontend/vite.config.ts`), so no CORS setup is needed.

For a production build pointing at a deployed API, set `VITE_API_URL` at build time:

```bash
VITE_API_URL=https://your-api.example.com pnpm run build
```

In that case the browser calls the API directly, so start the backend with `CORS_ORIGINS` set to your frontend's origin:

```bash
CORS_ORIGINS=https://your-frontend.example.com uvicorn backend.api:app --host 0.0.0.0 --port 8000
```

Run the frontend tests:

```bash
cd frontend && pnpm test
```

Type-check and bundle:

```bash
cd frontend && pnpm run build
```

### Listen mode

Open `http://localhost:5173/#/listen`, choose Auto-detect (or a source language) and a target language, then tap Start listening. Speech near the microphone appears as a translated transcript. The backend serves it over the `/listen` WebSocket using faster-whisper; set `ASR_MODEL` to change the model (default `large-v3-turbo`, about 1.6 GB downloaded on first start).

The browser only allows microphone access on `localhost` or HTTPS, so a phone on your LAN needs HTTPS. Chrome, Edge and Safari are the targets; Firefox may reject a 16 kHz audio context.

## Files

- `training/prepare_data.py` — downloads the en-sw corpus, cleans (length ratio, dedupe), splits train/val/test, saves to `data/`
- `training/train.py` — bidirectional fine-tuning (en→sw and sw→en in one model) with HF `Seq2SeqTrainer`
- `scripts/translate.py` — interactive REPL; `:swap` flips direction, `:quit` exits
- `training/evaluate.py` — BLEU + chrF on the held-out test split, both directions
- `backend/api.py` — FastAPI service (`/translate`, `/feedback`, `/languages`, `/health`)
- `backend/app.py` — Gradio demo
- `backend/engine.py` — translation engine (PyTorch or CTranslate2)
- `backend/feedback.py` — SQLite feedback store
- `scripts/convert_ct2.py` — converts the fine-tuned model to CTranslate2 int8
- `scripts/export_feedback.py` — exports user corrections as training pairs
- `frontend/` — Vite + React + TypeScript web UI (dev server proxies `/api` to the FastAPI service)

## Roadmap to local languages

1. Validate the pipeline on en⇄sw (this repo).
2. Pick the next language (e.g. Kikuyu). Gather parallel data: Masakhane, OPUS, Bible corpora, community translation drives.
3. Fine-tune the same checkpoint with the new pair added — NLLB is multilingual, one model serves all pairs.
4. For truly low-resource languages with no NLLB support, use sw or en as a pivot and back-translation to synthesize data.
5. Later: wrap in FastAPI for streaming "live" translation; add Whisper (ASR) + TTS for speech.

## Hardware notes (Apple Silicon)

Training auto-uses the `mps` device. Keep `--batch-size 8` with gradient accumulation; avoid fp16 on MPS. A 100k-sample epoch takes a few hours on an M5 Pro. For bigger runs, rent a cloud GPU and the same scripts work on CUDA unchanged.

"""FastAPI service for translation and feedback.

Usage:
    uvicorn backend.api:app --host 0.0.0.0 --port 8000

Environment:
    MODEL_PATH    model dir (default: models/nllb-en-sw-ct2 if it exists,
                  else models/nllb-en-sw)
    FEEDBACK_DB   SQLite feedback db path (default: feedback.db)
    CORS_ORIGINS  comma-separated list of allowed CORS origins (optional)
    ASR_MODEL     faster-whisper model for /listen (default: large-v3-turbo)
"""
import asyncio
import os
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from backend.asr import Segmenter, Transcriber
from backend.engine import LANGUAGES, Translator
from backend.feedback import FeedbackStore


class TranslateRequest(BaseModel):
    text: str
    source_lang: str
    target_lang: str


class TranslateResponse(BaseModel):
    translation: str
    source_lang: str
    target_lang: str


class FeedbackRequest(BaseModel):
    source_text: str
    source_lang: str
    target_lang: str
    translation: str
    rating: Literal["up", "down"] | None = None
    correction: str | None = None


class FeedbackResponse(BaseModel):
    id: int


def default_model_path():
    ct2 = "models/nllb-en-sw-ct2"
    return ct2 if os.path.exists(ct2) else "models/nllb-en-sw"


def create_app(translator=None, store=None, transcriber=None):
    if translator is not None and store is not None:
        app = FastAPI()
        app.state.translator = translator
        app.state.store = store
        app.state.transcriber = transcriber
    else:

        @asynccontextmanager
        async def lifespan(app):
            app.state.translator = Translator(os.environ.get("MODEL_PATH", default_model_path()))
            app.state.store = FeedbackStore(os.environ.get("FEEDBACK_DB", "feedback.db"))
            app.state.transcriber = None  # loaded on the first /listen so /translate starts without the ASR model
            yield

        app = FastAPI(lifespan=lifespan)

    cors_origins = os.environ.get("CORS_ORIGINS")
    if cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=[o.strip() for o in cors_origins.split(",") if o.strip()],
            allow_methods=["GET", "POST"],
            allow_headers=["Content-Type"],
        )

    @app.post("/translate", response_model=TranslateResponse)
    def translate(req: TranslateRequest):
        try:
            out = app.state.translator.translate(req.text, req.source_lang, req.target_lang)
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))
        return {"translation": out, "source_lang": req.source_lang, "target_lang": req.target_lang}

    @app.post("/feedback", response_model=FeedbackResponse)
    def feedback(req: FeedbackRequest):
        if req.source_lang not in LANGUAGES or req.target_lang not in LANGUAGES:
            raise HTTPException(status_code=422, detail="Unsupported language")
        try:
            row_id = app.state.store.add(
                req.source_lang,
                req.target_lang,
                req.source_text,
                req.translation,
                rating=req.rating,
                correction=req.correction,
            )
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))
        return {"id": row_id}

    @app.get("/languages")
    def languages():
        return LANGUAGES

    @app.get("/health")
    def health():
        return {"status": "ok", "backend": app.state.translator.backend, "model": app.state.translator.model_name}

    @app.websocket("/listen")
    async def listen(ws: WebSocket, source_lang: str = "auto", target_lang: str = ""):
        if (source_lang != "auto" and source_lang not in LANGUAGES) or target_lang not in LANGUAGES or source_lang == target_lang:
            await ws.close(code=1008, reason="Unsupported language")
            return
        await ws.accept()
        if app.state.transcriber is None:
            # shortcut: two first connections at once may both load the model; add a lock if that matters
            app.state.transcriber = await asyncio.to_thread(Transcriber, os.environ.get("ASR_MODEL", "large-v3-turbo"))
        seg = Segmenter()
        try:
            while True:
                data = await ws.receive_bytes()
                for audio in seg.feed(data):
                    try:
                        text, lang = await asyncio.to_thread(app.state.transcriber.transcribe, audio, source_lang)
                        if not text:
                            continue
                        if lang is None:
                            translation = ""
                        elif lang == target_lang:
                            translation = text
                        else:
                            translation = await asyncio.to_thread(app.state.translator.translate, text, lang, target_lang)
                        await ws.send_json(
                            {
                                "type": "phrase",
                                "source_text": text,
                                "source_lang": lang,
                                "translation": translation,
                                "target_lang": target_lang,
                            }
                        )
                    except (ValueError, RuntimeError) as e:  # one bad phrase must not end the session
                        await ws.send_json({"type": "error", "detail": str(e)})
        except WebSocketDisconnect:
            return

    return app


app = create_app()

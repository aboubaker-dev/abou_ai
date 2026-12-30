"""Pictures from text, made by FLUX on Cloudflare Workers AI (free daily allowance)."""
import base64
import io
import os
import re
import uuid
from collections import defaultdict, deque
import time

import requests
from flask import Blueprint, current_app, jsonify, request, send_from_directory, session
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

import auth

ACCOUNT = os.environ.get("CF_ACCOUNT_ID", "").strip()
TOKEN = os.environ.get("CF_API_TOKEN", "").strip()
FLUX = "@cf/black-forest-labs/flux-1-schnell"
FOLDER = auth.DATA / "images"
bp = Blueprint("images", __name__, url_prefix="/api")
recent: dict[int, deque] = defaultdict(deque)


def error(message: str, status: int):
    return jsonify(error={"message": message}), status


def keep(picture: bytes):
    """Kept on disk, one folder per account, so chats only store a short address."""
    folder = FOLDER / str(session["user"])
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.jpg"
    (folder / name).write_bytes(picture)
    return jsonify(url=f"/api/images/{name}")


def clearer(picture: bytes) -> bytes:
    """Enlarges and sharpens the person's own photo. Nothing in it is invented."""
    img = Image.open(io.BytesIO(picture))
    if img.width * img.height > 16_000_000:
        raise ValueError("too many pixels")
    img = ImageOps.exif_transpose(img).convert("RGBA")
    img = Image.alpha_composite(Image.new("RGBA", img.size, "white"), img).convert("RGB")
    scale = max(1.0, min(2.0, 2400 / max(img.size)))
    img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    img = img.filter(ImageFilter.UnsharpMask(radius=2, percent=120, threshold=3))
    img = ImageEnhance.Contrast(img).enhance(1.06)
    out = io.BytesIO()
    img.save(out, "JPEG", quality=92)
    return out.getvalue()


@bp.post("/enhance")
@auth.signed_in
def enhance():
    body = request.get_json(silent=True)
    data = str(body.get("image", "")) if isinstance(body, dict) else ""
    if not data.startswith("data:image/") or len(data) > 4_000_000:
        return error("Attach one photo of up to 2 MB.", 400)
    try:
        return keep(clearer(base64.b64decode(data.split(",", 1)[1])))
    except (OSError, ValueError, IndexError):
        current_app.logger.warning("enhance failed", exc_info=True)
        return error("This photo could not be opened.", 400)


def in_english(prompt: str) -> str:
    """FLUX reads English best, so Gemini rewrites the request first. The original is used if that fails."""
    key = os.environ.get("AI_API_KEY", "")
    base = os.environ.get("AI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/openai").rstrip("/").removesuffix("/openai")
    model = os.environ.get("AI_MODEL", "gemini-3.8-flash")
    ask = ("Turn this request for a picture into one English prompt for an image generator. Keep every detail asked for. "
           "Reply with the prompt only.\n\nRequest: " + prompt)
    try:
        res = requests.post(f"{base}/models/{model}:generateContent", headers={"x-goog-api-key": key},
                            json={"contents": [{"role": "user", "parts": [{"text": ask}]}]}, timeout=(10, 30))
        res.raise_for_status()
        parts = res.json()["candidates"][0]["content"]["parts"]
        return "".join(p.get("text", "") for p in parts if not p.get("thought")).strip() or prompt
    except (requests.RequestException, ValueError, KeyError, IndexError):
        return prompt


@bp.post("/image")
@auth.signed_in
def create():
    body = request.get_json(silent=True)
    prompt = str(body.get("prompt", "")).strip() if isinstance(body, dict) else ""
    if not prompt or len(prompt) > 2000:
        return error("Describe the picture in up to 2000 characters.", 400)
    if not re.fullmatch(r"[0-9a-fA-F]{32}", ACCOUNT) or not TOKEN:
        return error("Pictures are not set up: run start.ps1 and enter the Cloudflare account ID and token.", 503)
    mine, now = recent[session["user"]], time.time()
    while mine and now - mine[0] > 60:
        mine.popleft()
    if len(mine) >= 4:
        return error("Too many pictures at once. Wait a minute.", 429)
    mine.append(now)
    try:
        res = requests.post(f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/ai/run/{FLUX}",
                            headers={"Authorization": f"Bearer {TOKEN}"},
                            json={"prompt": in_english(prompt)[:2048], "steps": 4}, timeout=(10, 90))
        if res.status_code in (401, 403):
            return error("Cloudflare refused the token or account ID.", 502)
        if res.status_code == 429:
            return error("Today's free pictures are used up. Try again tomorrow.", 429)
        if res.status_code != 200:
            current_app.logger.warning("cloudflare %s: %s", res.status_code, res.text[:500])
            return error("Cloudflare could not make this picture. Check the server window.", 502)
        picture = base64.b64decode(res.json()["result"]["image"])
    except (requests.RequestException, ValueError, KeyError, TypeError):
        current_app.logger.warning("picture failed", exc_info=True)
        return error("The picture could not be made.", 502)
    return keep(picture)


@bp.get("/images/<name>")
@auth.signed_in
def show(name: str):
    return send_from_directory(FOLDER / str(session["user"]), name)

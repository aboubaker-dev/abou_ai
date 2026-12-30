"""elbo server: serves the built web app and keeps the API key off the browser."""
import base64
import gzip
import json
import os
import time
from collections import defaultdict, deque
from pathlib import Path

import requests
from flask import Flask, Response, jsonify, request, send_from_directory, stream_with_context
from werkzeug.middleware.proxy_fix import ProxyFix

import auth
import images
import sync

DIST = Path(__file__).resolve().parent.parent / "dist"
API_KEY = os.environ.get("AI_API_KEY", "")
BASE_URL = os.environ.get("AI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/openai").rstrip("/")
MODEL = os.environ.get("AI_MODEL", "gemini-3.8-flash")
PER_MINUTE = int(os.environ.get("RATE_PER_MINUTE", "6"))
PER_DAY = int(os.environ.get("RATE_PER_DAY", "200"))  # all visitors together

app = Flask(__name__, static_folder=None)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1)  # real visitor IP behind the host's proxy
MAX_CHAT = 32 * 1024 * 1024
MAX_VIDEO = 2 * 1024 * 1024 * 1024  # Gemini's limit per file on the free tier
app.config["MAX_CONTENT_LENGTH"] = MAX_VIDEO
auth.setup(app)
app.register_blueprint(images.bp)
sync.setup(app)
VIDEO_TYPES = {"video/mp4": "video/mp4", "video/webm": "video/webm",
               "video/quicktime": "video/mov", "video/mpeg": "video/mpeg"}


def native_base() -> str:
    return BASE_URL.removesuffix("/openai")

visits: dict[str, deque] = defaultdict(deque)
today: deque = deque()

# Claude is paid, so it is optional and has its own daily cap for all visitors together.
CLAUDE_KEY = os.environ.get("CLAUDE_API_KEY", "")
CLAUDE_MODELS = {"opus": "claude-opus-5-6", "fable": "claude-fable-5-2"}
CLAUDE_PER_DAY = int(os.environ.get("CLAUDE_PER_DAY", "20"))
claude_today: deque = deque()

# Groq has a free plan: fast, text only, and with a small allowance of words per minute.
GROQ_KEY = os.environ.get("GROQ_API_KEY", "")
GROQ_MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b")


def for_groq(messages: list, room: int = 9000) -> list | None:
    """The instructions and as much of the end of the talk as fits.

    None when the newest question comes with a picture. Older pictures are only mentioned,
    so one picture does not shut Groq out of the whole chat."""
    texts = []
    newest = next((m for m in reversed(messages) if m.get("role") == "user"), None)
    for m in messages:
        content = m.get("content")
        if isinstance(content, list):
            if m is newest and any(part.get("type") != "text" for part in content):
                return None
            content = "\n".join(str(part.get("text", "")) if part.get("type") == "text"
                                else "[a picture you cannot see]" for part in content)
        texts.append({"role": m.get("role"), "content": str(content)})
    system = [m for m in texts if m["role"] == "system"]
    kept = []
    for m in reversed([m for m in texts if m["role"] != "system"]):
        room -= len(m["content"])
        if kept and room < 0:
            break
        kept.append(m)
    return system + kept[::-1]


def limited(ip: str) -> bool:
    """In-memory limit: resets on restart and assumes one worker process."""
    now = time.time()
    mine = visits[ip]
    while mine and now - mine[0] > 60:
        mine.popleft()
    while today and now - today[0] > 86400:
        today.popleft()
    if len(mine) >= PER_MINUTE or len(today) >= PER_DAY:
        return True
    mine.append(now)
    today.append(now)
    return False


phrases: dict[str, deque] = defaultdict(deque)


def voice_limited(ip: str) -> bool:
    """Speech arrives as many short phrases, so it is counted apart from chat messages."""
    now = time.time()
    mine = phrases[ip]
    while mine and now - mine[0] > 60:
        mine.popleft()
    if len(mine) >= 15:
        return True
    mine.append(now)
    return False


def fail(message: str, status: int):
    return jsonify(error={"message": message}), status


PACKABLE = {"text/html", "text/css", "text/javascript", "application/javascript", "application/json", "image/svg+xml"}


@app.after_request
def lighten(response):
    """Compresses pages and data, and lets the browser keep the built files: phones load far less."""
    if request.path.startswith("/assets/") and response.status_code == 200:
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    if (response.status_code != 200 or response.mimetype not in PACKABLE or "Content-Encoding" in response.headers
            or "gzip" not in request.headers.get("Accept-Encoding", "")
            or (response.is_streamed and not response.direct_passthrough)):
        return response
    response.direct_passthrough = False
    data = response.get_data()
    if len(data) > 1000:
        response.set_data(gzip.compress(data, 6))
        response.headers["Content-Encoding"] = "gzip"
        response.headers.add("Vary", "Accept-Encoding")
    return response


@app.get("/api/health")
def health():
    return jsonify(ready=bool(API_KEY), model=MODEL)


def has_video(messages: list) -> bool:
    return any(
        isinstance(part, dict) and part.get("type") == "video_url"
        for m in messages if isinstance(m, dict) and isinstance(m.get("content"), list)
        for part in m["content"]
    )


def to_gemini(messages: list, temperature) -> dict:
    """Video is not part of the OpenAI-style endpoint, so it goes to Gemini's own format."""
    system, contents = [], []
    for m in messages:
        content = m.get("content")
        if m.get("role") == "system":
            system.append({"text": str(content)})
            continue
        parts = []
        for part in content if isinstance(content, list) else [{"type": "text", "text": content}]:
            if part.get("type") == "text":
                parts.append({"text": str(part.get("text"))})
                continue
            url = (part.get(part.get("type")) or {}).get("url", "")
            if part.get("type") == "video_url" and url.startswith(f"{native_base()}/files/"):
                mime = VIDEO_TYPES.get(part["video_url"].get("mime_type"), "video/mp4")
                parts.append({"fileData": {"mimeType": mime, "fileUri": url}})
                continue
            head, _, data = url.partition(",")
            if head.startswith("data:") and data:
                mime = head[5:].split(";")[0]
                parts.append({"inlineData": {"mimeType": mime, "data": data}})
        contents.append({"role": "model" if m.get("role") == "assistant" else "user", "parts": parts})
    config = {"maxOutputTokens": 8000}
    if temperature is not None:
        config["temperature"] = temperature
    body = {"contents": contents, "generationConfig": config}
    if system:
        body["systemInstruction"] = {"parts": system}
    return body


def as_openai_stream(upstream):
    """Rewrites Gemini's stream into the chunks the browser already reads."""
    with upstream:
        for line in upstream.iter_lines():
            if not line.startswith(b"data:"):
                continue
            event = json.loads(line[5:])
            if "error" in event:
                yield f"data: {json.dumps({'error': event['error']})}\n\n"
                return
            for candidate in event.get("candidates", [])[:1]:
                parts = candidate.get("content", {}).get("parts", [])
                text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
                finish = "length" if candidate.get("finishReason") == "MAX_TOKENS" else None
                chunk = {"choices": [{"delta": {"content": text}, "finish_reason": finish}]}
                yield f"data: {json.dumps(chunk)}\n\n"
        yield "data: [DONE]\n\n"


class Sized:
    """Lets requests pass the upload on piece by piece, without holding it in memory."""

    def __init__(self, stream, length: int):
        self.stream, self.length = stream, length

    def __len__(self) -> int:
        return self.length

    def read(self, size: int = -1) -> bytes:
        return self.stream.read(size)


@app.post("/api/files")
@auth.signed_in
def upload():
    if not API_KEY:
        return fail("The server has no AI_API_KEY set.", 503)
    if not BASE_URL.endswith("/openai"):
        return fail("Video needs the Gemini provider.", 400)
    mime = VIDEO_TYPES.get(request.mimetype)
    length = request.content_length
    if not mime or not length:
        return fail("Send an MP4, WebM, MOV or MPEG video.", 400)
    if limited(request.remote_addr or "?"):
        return fail("Too many requests for now. Try again later.", 429)

    host = native_base()
    root, version = host.rsplit("/", 1)
    key = {"x-goog-api-key": API_KEY}
    try:
        start = requests.post(
            f"{root}/upload/{version}/files",
            headers={**key, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
                     "X-Goog-Upload-Header-Content-Length": str(length),
                     "X-Goog-Upload-Header-Content-Type": mime},
            json={"file": {"display_name": "video"}},
            timeout=(10, 60),
        )
        target = start.headers.get("x-goog-upload-url")
        if start.status_code != 200 or not target:
            app.logger.warning("upload start %s: %s", start.status_code, start.text[:500])
            return fail("The AI provider refused the upload. Check the server logs.", 502)
        sent = requests.post(
            target,
            headers={"X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize"},
            data=Sized(request.stream, length),
            timeout=(10, 600),
        )
        if sent.status_code != 200:
            app.logger.warning("upload %s: %s", sent.status_code, sent.text[:500])
            return fail("The AI provider refused the video. Check the server logs.", 502)
        file = sent.json()["file"]
        # Gemini has to process a video before it can be asked about.
        deadline = time.time() + 600
        while file.get("state") == "PROCESSING" and time.time() < deadline:
            time.sleep(3)
            file = requests.get(f"{host}/{file['name']}", headers=key, timeout=(10, 30)).json()
    except (requests.RequestException, ValueError, KeyError):
        app.logger.warning("upload failed", exc_info=True)
        return fail("The upload to the AI provider failed.", 502)
    if file.get("state") != "ACTIVE":
        return fail("Gemini could not process this video.", 502)
    return jsonify(uri=file["uri"])


@app.post("/api/transcribe")
@auth.signed_in
def transcribe():
    # Read the body first: refusing without reading it can cut the connection.
    if (request.content_length or 0) > 5 * 1024 * 1024:
        return fail("The recording is too long.", 413)
    audio = request.get_data()
    if not API_KEY:
        return fail("The server has no AI_API_KEY set.", 503)
    if not BASE_URL.endswith("/openai"):
        return fail("Voice input needs the Gemini provider.", 400)
    if request.mimetype != "audio/wav" or not audio:
        return fail("Send a WAV recording.", 400)
    if voice_limited(request.remote_addr or "?"):
        return fail("Too many recordings for now. Try again in a minute.", 429)
    ask = ("Write down exactly what is said, in the language spoken. Write Moroccan Darija in Arabic script. "
           "Reply with the words only. If there is no speech, reply with nothing.")
    try:
        res = requests.post(
            f"{native_base()}/models/{MODEL}:generateContent",
            headers={"x-goog-api-key": API_KEY},
            json={"contents": [{"role": "user", "parts": [
                {"text": ask},
                {"inlineData": {"mimeType": "audio/wav", "data": base64.b64encode(audio).decode()}},
            ]}]},
            timeout=(10, 90),
        )
        if res.status_code == 429:
            return fail("The AI quota is used up for now. Try again in a minute.", 429)
        if res.status_code != 200:
            app.logger.warning("provider %s: %s", res.status_code, res.text[:500])
            return fail("The AI provider rejected the recording. Check the server logs.", 502)
        parts = res.json()["candidates"][0].get("content", {}).get("parts", [])
    except (requests.RequestException, ValueError, KeyError, IndexError):
        app.logger.warning("transcription failed", exc_info=True)
        return fail("Could not turn the recording into text.", 502)
    return jsonify(text="".join(p.get("text", "") for p in parts if not p.get("thought")).strip())


@app.post("/api/chat/completions")
@auth.signed_in
def chat():
    if not API_KEY:
        return fail("The server has no AI_API_KEY set.", 503)
    if (request.content_length or 0) > MAX_CHAT:
        return fail("This message is too large.", 413)
    body = request.get_json(silent=True)
    messages = body.get("messages") if isinstance(body, dict) else None
    if not isinstance(messages, list) or not 0 < len(messages) <= 100:
        return fail("Send between 1 and 100 messages.", 400)
    if limited(request.remote_addr or "?"):
        return fail("Too many questions for now. Try again later.", 429)

    # The server picks the model and the output cap; the browser cannot change them.
    payload = {"model": MODEL, "messages": messages, "stream": True,
               "max_tokens": 32000 if BASE_URL.endswith("/openai") else 8000}
    temperature = body.get("temperature")
    if isinstance(temperature, (int, float)):
        payload["temperature"] = max(0, min(1, temperature))

    effort = body.get("reasoning_effort")
    if effort in ("low", "medium", "high"):
        payload["reasoning_effort"] = effort

    url = f"{BASE_URL}/chat/completions"
    headers = {"Authorization": f"Bearer {API_KEY}"}
    video = has_video(messages)
    if video:
        if not BASE_URL.endswith("/openai"):
            return fail("Video needs the Gemini provider.", 400)
        url = f"{BASE_URL.removesuffix('/openai')}/models/{MODEL}:streamGenerateContent?alt=sse"
        headers = {"x-goog-api-key": API_KEY}
        payload = to_gemini(messages, payload.get("temperature"))

    def send():
        return requests.post(url, json=payload, headers=headers, stream=True, timeout=(10, 180))

    claude = CLAUDE_MODELS.get(str(body.get("claude")))
    if claude:
        if not CLAUDE_KEY:
            return fail("Claude is not set up on this server yet. Pick elbo AI.", 503)
        if video:
            return fail("Video works with elbo AI only.", 400)
        while claude_today and time.time() - claude_today[0] > 86400:
            claude_today.popleft()
        if len(claude_today) >= CLAUDE_PER_DAY:
            return fail("Today's Claude questions are used up. Pick elbo AI.", 429)
        claude_today.append(time.time())
        url = "https://api.anthropic.com/v1/chat/completions"
        headers = {"Authorization": f"Bearer {CLAUDE_KEY}"}
        # No temperature: current Claude models refuse it.
        payload = {"model": claude, "messages": messages, "stream": True, "max_tokens": 16000}

    turbo = body.get("turbo") is True
    if turbo:
        if not GROQ_KEY:
            return fail("Groq is not set up on this server yet. Pick elbo AI.", 503)
        short = None if video else for_groq(messages)
        if short is None:
            # Groq cannot see: the everyday model takes this question, without the person having to switch.
            turbo = False
            messages.append({"role": "system", "content": f"This question has a picture or video, so you, {MODEL}, "
                             "answer it instead of the model named above."})
    if turbo:
        url = "https://api.groq.com/openai/v1/chat/completions"
        headers = {"Authorization": f"Bearer {GROQ_KEY}"}
        payload = {"model": GROQ_MODEL, "messages": short, "stream": True, "max_tokens": 3000,
                   "reasoning_effort": effort if effort in ("low", "medium", "high") else "medium"}

    try:
        upstream = send()
        if upstream.status_code == 400 and "reasoning_effort" in payload:
            # A model without this setting still answers, just without it.
            del payload["reasoning_effort"]
            upstream = send()
        # An overloaded provider usually answers a moment later.
        for wait in (2, 5):
            if upstream.status_code not in (500, 502, 503, 504, 529):
                break
            upstream.close()
            time.sleep(wait)
            upstream = send()
    except requests.RequestException:
        return fail("The AI provider could not be reached.", 502)

    if upstream.status_code != 200:
        code = upstream.status_code
        app.logger.warning("provider %s: %s", code, upstream.text[:500])
        if turbo and code in (413, 429):
            return fail("Groq's free limit is reached. Wait a minute, send something shorter, or pick elbo AI.", 429)
        if code == 429:
            return fail("Claude is rate limited right now. Try again later." if claude else "The free AI quota is used up for now. Try again later.", 429)
        if code >= 500:
            return fail(f"The AI provider is overloaded (code {code}). Try again in a minute.", 502)
        return fail(f"The AI provider rejected the request (code {code}).", 502)

    def relay():
        with upstream:
            yield from upstream.iter_content(chunk_size=None)

    return Response(
        stream_with_context(as_openai_stream(upstream) if video else relay()),
        mimetype="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/")
@app.get("/<path:path>")
def web(path: str = "index.html"):
    return send_from_directory(DIST, path if (DIST / path).is_file() else "index.html")


if __name__ == "__main__":
    app.run(port=5000, threaded=True)

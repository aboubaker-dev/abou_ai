"""Accounts: email and password. Only a salted hash of the password is stored."""
import os
import re
import secrets
import smtplib
import sqlite3
import time
from collections import defaultdict, deque
from contextlib import closing
from datetime import timedelta
from email.message import EmailMessage
from email.utils import formatdate
from functools import wraps
from pathlib import Path

from flask import Blueprint, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

DATA = Path(os.environ.get("DATA_DIR") or Path(__file__).resolve().parent / "data")
DB = DATA / "users.db"
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
bp = Blueprint("auth", __name__, url_prefix="/api/auth")
tries: dict[str, deque] = defaultdict(deque)
PHONE = re.compile(r"^\+?\d{8,15}$")
GENDERS = {"male", "female", "unspecified"}
CODE_MINUTES = 10
# Without these two the code is printed in the server window instead of being mailed.
SMTP_USER = os.environ.get("SMTP_USER", "").strip()
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "").replace(" ", "")
SMTP_HOST = os.environ.get("SMTP_HOST", "smtp.gmail.com")
pending: dict[str, dict] = {}  # sign-ups waiting for their code; lost on restart
mailed: dict[str, deque] = defaultdict(deque)


def setup(app) -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    key_file = DATA / "secret.key"
    if not key_file.exists():
        key_file.write_text(secrets.token_hex(32))
    app.config.update(
        SECRET_KEY=key_file.read_text().strip(),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("HTTPS_ONLY") == "1",
        PERMANENT_SESSION_LIFETIME=timedelta(days=30),
    )
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL)")
        have = {row[1] for row in db.execute("PRAGMA table_info(users)")}
        for column in ("age INTEGER", "gender TEXT", "phone TEXT"):
            if column.split()[0] not in have:
                db.execute(f"ALTER TABLE users ADD COLUMN {column}")
    app.register_blueprint(bp)


def error(message: str, status: int):
    return jsonify(error={"message": message}), status


def too_many(ip: str) -> bool:
    """Slows down password guessing."""
    now = time.time()
    mine = tries[ip]
    while mine and now - mine[0] > 60:
        mine.popleft()
    if len(mine) >= 10:
        return True
    mine.append(now)
    return False


def credentials():
    body = request.get_json(silent=True)
    body = body if isinstance(body, dict) else {}
    return str(body.get("email", "")).strip().lower(), str(body.get("password", ""))


def start_session(user_id: int, email: str):
    session.clear()
    session.permanent = True
    session["user"] = user_id
    session["email"] = email
    return jsonify(email=email)


def send_code(email: str, code: str) -> bool:
    """True when the code went out by email, False when it was only printed here."""
    if not (SMTP_USER and SMTP_PASSWORD):
        print(f"\n*** abou.ai verification code for {email}: {code} ***\n", flush=True)
        return False
    message = EmailMessage()
    message["Subject"] = f"{code} is your abou.ai code"
    # A plain address: a dot in an unquoted sender name makes the header invalid.
    message["From"] = SMTP_USER
    message["To"] = email
    message["Date"] = formatdate(localtime=True)
    message.set_content(f"Your abou.ai verification code is {code}\n\nIt works for {CODE_MINUTES} minutes. "
                        "If you did not ask for it, ignore this email.")
    with smtplib.SMTP_SSL(SMTP_HOST, 465, timeout=20) as server:
        server.login(SMTP_USER, SMTP_PASSWORD)
        server.send_message(message)
    return True


def account_exists(email: str) -> bool:
    with closing(sqlite3.connect(DB)) as db:
        return db.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone() is not None


@bp.post("/register")
def register():
    """Step one: check the form and send a code. No account exists yet."""
    email, password = credentials()
    body = request.get_json(silent=True)
    body = body if isinstance(body, dict) else {}
    if too_many(request.remote_addr or "?"):
        return error("Too many attempts. Wait a minute.", 429)
    if len(email) > 254 or not EMAIL.match(email):
        return error("Enter a valid email address.", 400)
    if not 8 <= len(password) <= 128:
        return error("The password needs at least 8 characters.", 400)
    age = str(body.get("age", ""))
    if not age.isdecimal() or not 13 <= int(age) <= 120:
        return error("Enter an age between 13 and 120.", 400)
    if body.get("gender") not in GENDERS:
        return error("Choose a gender.", 400)
    phone = re.sub(r"[ .()-]", "", str(body.get("phone", "")))
    if not PHONE.match(phone):
        return error("Enter a valid phone number.", 400)
    if account_exists(email):
        return error("This email already has an account. Sign in instead.", 409)

    now = time.time()
    sent = mailed[email]
    while sent and now - sent[0] > 600:
        sent.popleft()
    if len(sent) >= 3:
        return error("Too many codes for this email. Try again in a few minutes.", 429)
    code = f"{secrets.randbelow(10**6):06d}"
    try:
        by_email = send_code(email, code)
    except (OSError, smtplib.SMTPException) as problem:
        print(f"Email failed: {type(problem).__name__}: {problem}", flush=True)
        return error("The email could not be sent. Check the server window.", 502)
    sent.append(now)
    pending[email] = {"code": code, "until": now + CODE_MINUTES * 60, "tries": 0,
                      "row": (email, generate_password_hash(password), int(age), body["gender"], phone)}
    return jsonify(email=email, byEmail=by_email)


@bp.post("/verify")
def verify():
    """Step two: the right code creates the account."""
    email, _ = credentials()
    body = request.get_json(silent=True)
    code = str(body.get("code", "")) if isinstance(body, dict) else ""
    if too_many(request.remote_addr or "?"):
        return error("Too many attempts. Wait a minute.", 429)
    waiting = pending.get(email)
    if not waiting or time.time() > waiting["until"]:
        pending.pop(email, None)
        return error("This code has expired. Ask for a new one.", 400)
    if not secrets.compare_digest(code.encode(), waiting["code"].encode()):
        waiting["tries"] += 1
        if waiting["tries"] >= 5:
            pending.pop(email, None)
            return error("Too many wrong codes. Ask for a new one.", 400)
        return error("Wrong code.", 400)
    pending.pop(email, None)
    try:
        with closing(sqlite3.connect(DB)) as db, db:
            db.execute("INSERT INTO users (email, password, age, gender, phone) VALUES (?, ?, ?, ?, ?)",
                                 waiting["row"])
    except sqlite3.IntegrityError:
        return error("This email already has an account. Sign in instead.", 409)
    return jsonify(email=email)  # they sign in themselves next


@bp.post("/login")
def login():
    email, password = credentials()
    if too_many(request.remote_addr or "?"):
        return error("Too many attempts. Wait a minute.", 429)
    with closing(sqlite3.connect(DB)) as db:
        row = db.execute("SELECT id, password FROM users WHERE email = ?", (email,)).fetchone()
    if not row or not check_password_hash(row[1], password[:128]):
        return error("Wrong email or password.", 401)
    return start_session(row[0], email)


@bp.post("/logout")
def logout():
    session.clear()
    return jsonify(ok=True)


@bp.get("/me")
def me():
    return jsonify(email=session.get("email"))


def signed_in(view):
    @wraps(view)
    def guarded(*args, **kwargs):
        if "user" not in session:
            return error("Sign in first.", 401)
        return view(*args, **kwargs)
    return guarded

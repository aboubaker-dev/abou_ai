"""Chats, projects and saved prompts kept with the account, so every browser and PC shows the same."""
import json
import sqlite3
from contextlib import closing

from flask import Blueprint, jsonify, request, session

import auth

KINDS = {"chat", "project", "prompt"}
MAX_ITEM = 6 * 1024 * 1024
MAX_SENT_FILE = 100_000  # characters; bigger attached files are not sent to other devices
bp = Blueprint("sync", __name__, url_prefix="/api/sync")


def setup(app) -> None:
    with closing(sqlite3.connect(auth.DB)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS items (user INTEGER NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL,"
                   " updated INTEGER NOT NULL, data TEXT, PRIMARY KEY (user, kind, id))")
    app.register_blueprint(bp)


@bp.get("")
@auth.signed_in
def everything():
    return rows_for({})


@bp.post("/pull")
@auth.signed_in
def pull():
    """Only what this browser lacks: it says which version of each item it already has."""
    body = request.get_json(silent=True)
    have = body.get("have") if isinstance(body, dict) else None
    return rows_for(have if isinstance(have, dict) else {}, light=True)


def rows_for(have: dict, light: bool = False):
    with closing(sqlite3.connect(auth.DB)) as db:
        rows = db.execute("SELECT kind, id, updated, data FROM items WHERE user = ?", (session["user"],)).fetchall()
    read = (lambda d: without_big_files(json.loads(d))) if light else json.loads
    return jsonify(items=[{"kind": k, "id": i, "updated": u, "data": read(d) if d else None}
                          for k, i, u, d in rows
                          if not (isinstance(have.get(f"{k}:{i}"), int) and have[f"{k}:{i}"] >= u)])


def without_big_files(item):
    """A phone only needs the words; the files stay here (keep_files protects them)."""
    for message in item.get("messages", []) if isinstance(item, dict) else []:
        for attached in (message.get("attachments") or []) if isinstance(message, dict) else []:
            if isinstance(attached, dict) and len(attached.get("data") or "") > MAX_SENT_FILE:
                attached["data"] = ""
    return item


def keep_files(db, row):
    """A phone short of space holds a chat without its attached files. That copy must not erase them here."""
    user, kind, item, updated, data = row
    if kind != "chat" or not data:
        return row
    old = db.execute("SELECT data FROM items WHERE user = ? AND kind = ? AND id = ?", (user, kind, item)).fetchone()
    if not old or not old[0]:
        return row
    try:
        files = {a["id"]: a["data"] for m in json.loads(old[0])["messages"] for a in m.get("attachments") or [] if a.get("data")}
        chat = json.loads(data)
        for message in chat["messages"]:
            for attached in message.get("attachments") or []:
                if not attached.get("data") and attached.get("id") in files:
                    attached["data"] = files[attached["id"]]
    except (KeyError, TypeError, AttributeError):
        return row
    return user, kind, item, updated, json.dumps(chat)


@bp.post("")
@auth.signed_in
def push():
    """One change per item; data null means it was deleted. An older change never replaces a newer one."""
    body = request.get_json(silent=True)
    changes = body.get("changes") if isinstance(body, dict) else None
    if not isinstance(changes, list):
        return auth.error("Nothing to save.", 400)
    rows = []
    for c in changes:
        if not (isinstance(c, dict) and c.get("kind") in KINDS and isinstance(c.get("id"), str)
                and 0 < len(c["id"]) <= 200 and isinstance(c.get("updated"), int) and 0 <= c["updated"] < 2**53):
            return auth.error("Bad change.", 400)
        data = None if c.get("data") is None else json.dumps(c["data"])
        if data and len(data) > MAX_ITEM:
            return auth.error("Too large to save.", 413)
        rows.append((session["user"], c["kind"], c["id"], c["updated"], data))
    with closing(sqlite3.connect(auth.DB)) as db, db:
        rows = [keep_files(db, row) for row in rows]
        db.executemany("INSERT INTO items VALUES (?, ?, ?, ?, ?) ON CONFLICT (user, kind, id) DO UPDATE SET"
                       " updated = excluded.updated, data = excluded.data WHERE excluded.updated >= items.updated", rows)
    return jsonify(ok=True)

#!/usr/bin/env python3
"""Mada Tech Solutions server.

Serves the app and provides company workspaces:
- Each company (created in Mada Workspace) gets its own login and its own data,
  starting empty. Companies never see each other's data.
- MED-AFRO and other local accounts keep using the browser's own storage; the
  server is not involved for them.
- Mada Workspace manages company logins through the internal API, which needs
  the shared INTERNAL_KEY.

Standard library only. Data is kept in DATA_DIR (a mounted volume on Railway).
"""
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import threading
import time
import traceback
import uuid
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get("DATA_DIR") or os.path.join(ROOT, "data")
DB_PATH = os.path.join(DATA_DIR, "mada-tech.db")
HOST = os.environ.get("HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "8080"))
INTERNAL_KEY = os.environ.get("INTERNAL_KEY", "")
ITERATIONS = 150000
SESSION_HOURS = 12
MAX_BODY = 8_000_000
MAX_VALUE = 5_000_000

STATIC_FILES = {"index.html", "favicon.png", "logo-icon.png", "logo-full.jpg"}
STATIC_DIRS = ("css/", "js/")

SESSIONS = {}  # token -> {"tenant": id, "expires": float}; cleared on restart
WRITE_LOCK = threading.Lock()
USERS_KEY = "login_demo_users"


class ApiError(Exception):
    def __init__(self, status, message, code=None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.code = code


# ---------- passwords (same method the app uses in the browser) ----------

def hash_password(password, salt_hex=None):
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS, dklen=32)
    return salt.hex(), digest.hex()


def check_password(password, salt_hex, hash_hex):
    if not salt_hex or not hash_hex:
        return False
    _, digest = hash_password(password, salt_hex)
    return hmac.compare_digest(digest, hash_hex)


# ---------- database ----------

SCHEMA = """
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  active INTEGER NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS kv (
  tenant_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
  PRIMARY KEY (tenant_id, key));
CREATE TABLE IF NOT EXISTS tenant_users (
  email TEXT PRIMARY KEY, tenant_id TEXT NOT NULL);
"""


@contextmanager
def db():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    os.makedirs(DATA_DIR, exist_ok=True)
    with db() as conn:
        conn.executescript(SCHEMA)


def parse_users(raw):
    try:
        users = json.loads(raw) if raw else {}
        return users if isinstance(users, dict) else {}
    except ValueError:
        return {}


def sync_tenant_users(conn, tenant_id, users):
    """Keep the email -> workspace index in step with the workspace's login records."""
    emails = [e.strip().lower() for e in users.keys() if isinstance(e, str) and e.strip()]
    for e in emails:
        row = conn.execute("SELECT tenant_id FROM tenant_users WHERE email=?", (e,)).fetchone()
        if row and row["tenant_id"] != tenant_id:
            raise ApiError(409, "That email is already used by another workspace.")
    conn.execute("DELETE FROM tenant_users WHERE tenant_id=?", (tenant_id,))
    for e in emails:
        conn.execute("INSERT INTO tenant_users (email, tenant_id) VALUES (?, ?)", (e, tenant_id))


def read_users(conn, tenant_id):
    row = conn.execute("SELECT value FROM kv WHERE tenant_id=? AND key=?", (tenant_id, USERS_KEY)).fetchone()
    return parse_users(row["value"] if row else "")


def write_users(conn, tenant_id, users):
    raw = json.dumps(users)
    conn.execute("INSERT OR REPLACE INTO kv (tenant_id, key, value) VALUES (?,?,?)", (tenant_id, USERS_KEY, raw))
    sync_tenant_users(conn, tenant_id, users)


# ---------- auth ----------

def tenant_from_headers(headers):
    auth = headers.get("Authorization", "") or ""
    token = auth[7:] if auth.startswith("Bearer ") else ""
    session = SESSIONS.get(token)
    if not session or session["expires"] < time.time():
        SESSIONS.pop(token, None)
        raise ApiError(401, "Please log in.")
    with db() as conn:
        row = conn.execute("SELECT active FROM tenants WHERE id=?", (session["tenant"],)).fetchone()
    if not row or not row["active"]:
        SESSIONS.pop(token, None)
        raise ApiError(403, "This company's access is suspended. Contact Mada Tech Solutions.", "suspended")
    return session["tenant"], token


def require_internal(headers):
    if not INTERNAL_KEY:
        raise ApiError(503, "Internal access is not configured.")
    given = headers.get("X-Internal-Key", "") or ""
    if not hmac.compare_digest(given, INTERNAL_KEY):
        raise ApiError(403, "Not allowed.")


# ---------- tenant (company) API ----------

def default_profile(name, email):
    """A company's own details, blank except its name and login email. The app's MED-AFRO
    defaults never apply to a company, so every field it reads is present here."""
    return {"name": name, "kra": "", "email": email, "phone": "", "pobox": "", "address": "", "web": "", "logo": "",
            "pay": {"bank": "", "accName": "", "accNo": "", "paybill": "", "paybillAcc": ""}}


def tenant_login(body):
    email = str(body.get("email", "")).strip().lower()
    password = body.get("password") if isinstance(body.get("password"), str) else ""
    with db() as conn:
        row = conn.execute("SELECT tenant_id FROM tenant_users WHERE email=?", (email,)).fetchone()
        if not row:
            raise ApiError(404, "Not a company login.", "not_company")
        tenant_id = row["tenant_id"]
        record = read_users(conn, tenant_id).get(email) or {}
        tenant = conn.execute("SELECT active FROM tenants WHERE id=?", (tenant_id,)).fetchone()
        if not tenant:
            raise ApiError(404, "Not a company login.", "not_company")
        ok = bool(password) and check_password(password, record.get("salt"), record.get("hash"))
        if not ok:
            time.sleep(0.6)
            raise ApiError(401, "Email or password is incorrect.")
        if not tenant["active"]:
            raise ApiError(403, "This company's access is suspended. Contact Mada Tech Solutions.", "suspended")
    token = secrets.token_urlsafe(32)
    SESSIONS[token] = {"tenant": tenant_id, "expires": time.time() + SESSION_HOURS * 3600}
    return {"token": token}


def tenant_session(tenant_id, _token, _body):
    """The company's own data, for the page that opens its workspace."""
    with db() as conn:
        t = conn.execute("SELECT email, name FROM tenants WHERE id=?", (tenant_id,)).fetchone()
        kv = {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM kv WHERE tenant_id=?", (tenant_id,))}
    if "nc_company_profile" not in kv:
        kv["nc_company_profile"] = json.dumps(default_profile(t["name"], t["email"]))
    return {"email": t["email"], "kv": kv}


def tenant_logout(_tenant_id, token, _body):
    SESSIONS.pop(token, None)
    return {"ok": True}


def tenant_put_kv(tenant_id, _token, body):
    setter = body.get("set", {})
    deleter = body.get("del", [])
    if not isinstance(setter, dict) or not isinstance(deleter, list):
        raise ApiError(400, "Send valid data.")
    if len(setter) + len(deleter) > 500:
        raise ApiError(413, "Too many changes at once.")
    with WRITE_LOCK, db() as conn:
        for k, v in setter.items():
            if not isinstance(k, str) or not isinstance(v, str) or len(k) > 200 or len(v) > MAX_VALUE:
                raise ApiError(400, "Send valid data.")
        users_changed = USERS_KEY in setter
        for k, v in setter.items():
            conn.execute("INSERT OR REPLACE INTO kv (tenant_id, key, value) VALUES (?,?,?)", (tenant_id, k, v))
        for k in deleter:
            if not isinstance(k, str):
                raise ApiError(400, "Send valid data.")
            conn.execute("DELETE FROM kv WHERE tenant_id=? AND key=?", (tenant_id, k))
            if k == USERS_KEY:
                users_changed = True
        if users_changed:
            sync_tenant_users(conn, tenant_id, read_users(conn, tenant_id))
    return {"ok": True}


# ---------- internal API (used by Mada Workspace) ----------

def internal_create(body):
    tid = str(body.get("id", "")).strip()
    name = str(body.get("name", "")).strip()[:120]
    email = str(body.get("email", "")).strip().lower()
    contact = str(body.get("contact", "")).strip()[:120]
    password = body.get("password") if isinstance(body.get("password"), str) else ""
    if not re.match(r"^[0-9a-f]{32}$", tid):
        raise ApiError(400, "Send a valid company id.")
    if not name or not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        raise ApiError(400, "Enter a valid login email.")
    if len(password) < 8:
        raise ApiError(400, "Use at least 8 characters for the password.")
    salt, digest = hash_password(password)
    record = {"email": email, "name": contact or name, "role": "admin", "active": True,
              "salt": salt, "hash": digest, "created": int(time.time() * 1000)}
    with WRITE_LOCK, db() as conn:
        if conn.execute("SELECT 1 FROM tenants WHERE id=?", (tid,)).fetchone():
            raise ApiError(409, "This company already has a workspace.")
        if conn.execute("SELECT 1 FROM tenant_users WHERE email=?", (email,)).fetchone():
            raise ApiError(409, "That login email is already used.")
        conn.execute("INSERT INTO tenants (id, email, name, active, created) VALUES (?,?,?,?,?)",
                     (tid, email, name, 1, int(time.time() * 1000)))
        write_users(conn, tid, {email: record})
        conn.execute("INSERT OR REPLACE INTO kv (tenant_id, key, value) VALUES (?,?,?)",
                     (tid, "nc_company_profile", json.dumps(default_profile(name, email))))
    return {"ok": True}


def internal_status(tid, body):
    active = 1 if body.get("active") else 0
    with WRITE_LOCK, db() as conn:
        row = conn.execute("SELECT 1 FROM tenants WHERE id=?", (tid,)).fetchone()
        if not row:
            raise ApiError(404, "That workspace was not found.")
        conn.execute("UPDATE tenants SET active=? WHERE id=?", (active, tid))
    if not active:
        for token in [t for t, s in SESSIONS.items() if s["tenant"] == tid]:
            SESSIONS.pop(token, None)
    return {"ok": True}


def internal_password(tid, body):
    password = body.get("password") if isinstance(body.get("password"), str) else ""
    if len(password) < 8:
        raise ApiError(400, "Use at least 8 characters for the password.")
    salt, digest = hash_password(password)
    with WRITE_LOCK, db() as conn:
        t = conn.execute("SELECT email FROM tenants WHERE id=?", (tid,)).fetchone()
        if not t:
            raise ApiError(404, "That workspace was not found.")
        users = read_users(conn, tid)
        record = users.get(t["email"])
        if not record:
            raise ApiError(404, "That login was not found.")
        record["salt"], record["hash"] = salt, digest
        write_users(conn, tid, users)
    for token in [tk for tk, s in SESSIONS.items() if s["tenant"] == tid]:
        SESSIONS.pop(token, None)
    return {"ok": True}


def internal_delete(tid):
    with WRITE_LOCK, db() as conn:
        if not conn.execute("SELECT 1 FROM tenants WHERE id=?", (tid,)).fetchone():
            raise ApiError(404, "That workspace was not found.")
        conn.execute("DELETE FROM kv WHERE tenant_id=?", (tid,))
        conn.execute("DELETE FROM tenant_users WHERE tenant_id=?", (tid,))
        conn.execute("DELETE FROM tenants WHERE id=?", (tid,))
    for token in [t for t, s in SESSIONS.items() if s["tenant"] == tid]:
        SESSIONS.pop(token, None)
    return {"ok": True}


# ---------- routing ----------

ROUTES = [
    ("GET", re.compile(r"^/api/tenant/session$"), tenant_session),
    ("POST", re.compile(r"^/api/tenant/logout$"), tenant_logout),
    ("PUT", re.compile(r"^/api/tenant/kv$"), tenant_put_kv),
]
INTERNAL_ROUTES = [
    ("POST", re.compile(r"^/internal/tenants$"), lambda m, b: internal_create(b)),
    ("POST", re.compile(r"^/internal/tenants/([0-9a-f]{32})/status$"), lambda m, b: internal_status(m.group(1), b)),
    ("POST", re.compile(r"^/internal/tenants/([0-9a-f]{32})/password$"), lambda m, b: internal_password(m.group(1), b)),
    ("DELETE", re.compile(r"^/internal/tenants/([0-9a-f]{32})$"), lambda m, b: internal_delete(m.group(1))),
]


def read_body(headers, rfile):
    length = int(headers.get("Content-Length") or 0)
    if length > MAX_BODY:
        raise ApiError(413, "That request is too large.")
    if not length:
        return {}
    try:
        body = json.loads(rfile.read(length).decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise ApiError(400, "Send valid data.")
    if not isinstance(body, dict):
        raise ApiError(400, "Send valid data.")
    return body


def handle_api(method, path, headers, rfile):
    body = read_body(headers, rfile)
    if path == "/api/tenant/login" and method == "POST":
        return 200, tenant_login(body)
    for m, rx, fn in ROUTES:
        if m == method and rx.match(path):
            tenant_id, token = tenant_from_headers(headers)
            return 200, fn(tenant_id, token, body)
    raise ApiError(404, "Not found.")


def handle_internal(method, path, headers, rfile):
    require_internal(headers)
    body = read_body(headers, rfile)
    for m, rx, fn in INTERNAL_ROUTES:
        match = rx.match(path)
        if match and m == method:
            return 200, fn(match, body)
    raise ApiError(404, "Not found.")


# ---------- HTTP ----------

class Handler(BaseHTTPRequestHandler):
    server_version = "MadaTech"

    def log_message(self, fmt, *args):
        pass

    def _send(self, status, payload, ctype="application/json; charset=utf-8", cache="no-store"):
        data = payload if isinstance(payload, bytes) else json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def _route(self, method):
        path = unquote(urlparse(self.path).path)
        if path.startswith("/api/") or path.startswith("/internal/"):
            try:
                if path.startswith("/internal/"):
                    status, payload = handle_internal(method, path, self.headers, self.rfile)
                else:
                    status, payload = handle_api(method, path, self.headers, self.rfile)
            except ApiError as e:
                status, payload = e.status, {"error": e.message, "code": e.code}
            except Exception:
                traceback.print_exc()
                status, payload = 500, {"error": "Something went wrong on the server."}
            return self._send(status, payload)
        if method not in ("GET", "HEAD"):
            return self._send(405, {"error": "Not allowed."})
        return self._static(path)

    def _static(self, path):
        rel = os.path.normpath(path.lstrip("/") or "index.html").replace(os.sep, "/")
        if rel == ".":
            rel = "index.html"
        allowed = rel in STATIC_FILES or rel.startswith(STATIC_DIRS)
        full = os.path.join(ROOT, rel)
        if not allowed or not os.path.isfile(full):
            return self._send(404, {"error": "Not found."})
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype += "; charset=utf-8"
        with open(full, "rb") as f:
            data = f.read()
        return self._send(200, data, ctype, "no-cache")

    def do_GET(self):
        self._route("GET")

    def do_HEAD(self):
        self._route("GET")

    def do_POST(self):
        self._route("POST")

    def do_PUT(self):
        self._route("PUT")

    def do_DELETE(self):
        self._route("DELETE")


if __name__ == "__main__":
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print("Mada Tech Solutions listening on %s:%d" % (HOST, PORT), flush=True)
    server.serve_forever()

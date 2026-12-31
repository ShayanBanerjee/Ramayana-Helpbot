"""Looking after the database from the dashboard: how it is, a look inside, and copies of it.

Copies go to a folder on the same machine. That guards against mistakes, not against losing the
machine, so download one now and then.
"""
import os
import re
import sqlite3
from datetime import datetime

from sqlalchemy import func, text

from src.extensions import db
from src.models import utcnow

KEEP_BACKUPS = 10
PAGE = 25
_HIDDEN = {"password_hash", "token_hash"}  # never leaves the server, even to a superuser
_BACKUP_NAME = re.compile(r"^grantha-\d{8}-\d{6}\.db$")


class NotSqlite(Exception):
    pass


def _path() -> str:
    path = db.engine.url.database
    if db.engine.dialect.name != "sqlite" or not path or path == ":memory:":
        raise NotSqlite
    return path


def _folder() -> str:
    folder = os.path.join(os.path.dirname(_path()), "backups")
    os.makedirs(folder, mode=0o700, exist_ok=True)
    return folder


def backups() -> list:
    try:
        folder = _folder()
    except NotSqlite:
        return []
    names = sorted((n for n in os.listdir(folder) if _BACKUP_NAME.match(n)), reverse=True)
    return [{"name": n, "bytes": os.path.getsize(os.path.join(folder, n)),
             "time": datetime.strptime(n, "grantha-%Y%m%d-%H%M%S.db").isoformat()} for n in names]


def backup_path(name: str):
    """The file, or None. The name must be one we would have given, so it can't point elsewhere."""
    if not _BACKUP_NAME.match(name or ""):
        return None
    path = os.path.join(_folder(), name)
    return path if os.path.isfile(path) else None


def back_up() -> str:
    """A consistent copy while readers carry on, then lets go of the oldest past KEEP_BACKUPS."""
    name = f"grantha-{utcnow():%Y%m%d-%H%M%S}.db"
    target = os.path.join(_folder(), name)
    source, copy = sqlite3.connect(_path()), sqlite3.connect(target)
    try:
        source.backup(copy)
    finally:
        copy.close()
        source.close()
    os.chmod(target, 0o600)
    for old in backups()[KEEP_BACKUPS:]:
        os.remove(os.path.join(_folder(), old["name"]))
    return name


def check() -> str:
    """"ok", or what SQLite found wrong."""
    _path()
    return "; ".join(row[0] for row in db.session.execute(text("PRAGMA quick_check(5)")))


def optimise() -> None:
    _path()
    db.session.execute(text("PRAGMA optimize"))
    db.session.execute(text("PRAGMA wal_checkpoint(TRUNCATE)"))
    db.session.commit()


def tables() -> list:
    return [{"name": t.name, "rows": db.session.query(func.count()).select_from(t).scalar()} for t in db.metadata.sorted_tables]


def rows(table_name: str, page: int):
    """One page of a table, newest first, or None if there is no such table."""
    table = db.metadata.tables.get(table_name)
    if table is None:
        return None
    columns = [c for c in table.columns if c.name not in _HIDDEN]
    order = [table.c.created_at.desc()] if "created_at" in table.c else []
    order += [c.desc() for c in table.primary_key.columns]
    found = db.session.execute(db.select(*columns).order_by(*order).limit(PAGE).offset((page - 1) * PAGE))
    return {
        "columns": [c.name for c in columns],
        "rows": [[None if v is None else str(v)[:300] for v in row] for row in found],
    }


def overview() -> dict:
    try:
        path = _path()
        size = sum(os.path.getsize(p) for p in (path, path + "-wal") if os.path.exists(p))
    except NotSqlite:
        size = None
    return {"engine": db.engine.dialect.name, "bytes": size, "tables": tables(), "backups": backups(), "keep": KEEP_BACKUPS}

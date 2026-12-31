"""Who comes, and who may not ask.

A visit is one address, one reader (or "a guest") and one kind of device. The full address is kept for
`address_days`, so that a superuser can tell a flood from a family; after that only its first part stays,
and after 90 days the row goes. The privacy page says the same: change both together.

A restriction lets an address read but not ask. An address is often shared by a home, a school or a whole
mobile network, so it can cover guests alone, and it should have an end.
"""
from datetime import timedelta
from ipaddress import ip_address, ip_network

from flask import jsonify, request
from sqlalchemy.exc import IntegrityError

from src import accounts, site_settings
from src.extensions import db
from src.models import GuestSession, Restriction, User, Visit, utcnow
from src.roles import MOST_DAYS
from src.security import address_key, network

KEEP_DAYS = 90
WIDEST = {4: 16, 6: 32}  # a slip of the finger shouldn't shut out a country


def forget() -> None:
    """Keeps the promise about addresses."""
    now = utcnow()
    Visit.query.filter(Visit.last_seen < now - timedelta(days=KEEP_DAYS)).delete(synchronize_session=False)
    Visit.query.filter(
        Visit.address.isnot(None), Visit.last_seen < now - timedelta(days=site_settings.get("address_days"))
    ).update({Visit.address: None}, synchronize_session=False)
    Restriction.query.filter(Restriction.until < now - timedelta(days=KEEP_DAYS)).delete(synchronize_session=False)
    # Without this, old guests could still be sorted by where they came from.
    GuestSession.query.filter(
        GuestSession.address_key.isnot(None), GuestSession.created_at < now - timedelta(days=KEEP_DAYS)
    ).update({GuestSession.address_key: None}, synchronize_session=False)
    db.session.commit()


def note_visit(user_id: int = 0) -> None:
    """Counts one opening of the page. Never stops the page from opening."""
    who = {"address_key": address_key(), "user_id": user_id, "device": accounts.device()}
    address = request.remote_addr if site_settings.get("address_days") else None
    row = Visit.query.filter_by(**who)
    known = row.update({Visit.times: Visit.times + 1, Visit.last_seen: utcnow(), Visit.address: address}, synchronize_session=False)
    if not known:
        db.session.add(Visit(address=address, network=network(), **who))
    try:
        db.session.commit()
    except IntegrityError:  # two tabs opened together
        db.session.rollback()
    if not known:
        forget()


def parse(raw: str):
    """The network somebody typed: an address, a range such as 203.0.113.0/24, or the shortened form we
    show (203.0.113.x). ValueError, fit to show, if it is none of these."""
    text = (raw or "").strip()
    try:
        if text.endswith(".x"):
            found = ip_network(text[:-2] + ".0/24")
        elif text.endswith("::") and "/" not in text:
            found = ip_network(text + "/64")
        elif "/" in text:
            found = ip_network(text, strict=False)
        else:  # one home gets a whole /64 of IPv6
            address = ip_address(text)
            found = ip_network(f"{text}/{32 if address.version == 4 else 64}", strict=False)
    except ValueError:
        raise ValueError("That isn't a network address. Try one like 203.0.113.7 or 203.0.113.0/24.") from None
    if found.prefixlen < WIDEST[found.version]:
        raise ValueError(f"That range is too wide. The widest is /{WIDEST[found.version]}.")
    return found


def _inside(cidr: str, address: str) -> bool:
    try:
        return ip_address(address or "") in ip_network(cidr)
    except ValueError:
        return False


def covering(address: str, rows=None):
    """The restriction in force for this address, the strictest first, or None."""
    now = utcnow()
    rows = Restriction.query.all() if rows is None else rows
    found = [r for r in rows if (r.until is None or r.until > now) and _inside(r.cidr, address)]
    return min(found, key=lambda r: r.covers != "everyone", default=None)


def closed_to(user: User = None) -> bool:
    """Whether this caller may read but not ask. Superusers always may, or one could lock
    themselves out. An admin is stopped only by a superuser pausing them by name."""
    if user is not None:
        if user.is_owner:
            return False
        if user.is_restricted:
            return True
        if user.is_admin:
            return False
    found = covering(request.remote_addr)
    return bool(found) and (user is None or found.covers == "everyone")


def refusal():
    return jsonify({
        "error": "restricted",
        "message": "Asking has been switched off for you by the people who run Grantha. The library, the map and the legends "
                   "are still open. If this is a mistake, write to us from the Contact page.",
    }), 403


def restrict(raw: str, covers: str, days, reason: str, by: User) -> Restriction:
    """Adds one, or changes the one already there. ValueError with a message if it can't be."""
    found = parse(raw)
    if not by.is_owner:
        if covers != "guests" or not isinstance(days, int) or days > MOST_DAYS:
            raise ValueError(f"An admin can restrict guests only, for up to {MOST_DAYS} days.")
        if found.prefixlen < (24 if found.version == 4 else 64):
            raise ValueError("Only a superuser can restrict a network that wide.")
    if covers not in ("guests", "everyone"):
        raise ValueError("Choose guests or everyone.")
    if days is not None and (not isinstance(days, int) or isinstance(days, bool) or not 1 <= days <= 3650):
        raise ValueError("Days must be between 1 and 3650.")
    if _inside(str(found), request.remote_addr):
        raise ValueError("That is the network you are on now.")
    row = Restriction.query.filter_by(cidr=str(found)).first()
    if row and not by.is_owner and row.set_by != by.id:
        raise ValueError("Somebody else restricted this address, so it is theirs to change.")
    row = row or Restriction(cidr=str(found), set_by=None if by.is_owner else by.id)
    row.covers, row.reason = covers, reason.strip()[:200] or None
    row.until = utcnow() + timedelta(days=days) if days else None
    db.session.add(row)
    db.session.commit()
    return row

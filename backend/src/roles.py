"""Who may do what: readers, admins, and the superuser above them.

A superuser (named in .env, or made by scripts/create_superuser.py) may do everything, and is the only one
who can make an admin. An admin holds some of the POWERS below, chosen by the superuser under Dashboard,
Admins, or all of them if their address is in ADMIN_EMAILS. Nobody but a superuser reaches money, settings,
the database, keys, the diary, exports, deletion or password links, and no admin can touch an account of
their own rank or above.

Every admin route names what it needs (src/permissions.py); tests/test_roles.py walks all of them.
"""

POWERS = {
    "insights": ("See how the site is doing", "The overview and the workflow, without what anybody wrote."),
    "conversations": ("Read conversations", "What readers asked and were told, except a superuser's own."),
    "readers": ("Look after readers", "Find accounts and guests. Give Pro, pause or sign out a reader, or restrict guests from one address, for up to 31 days."),
    "stories": ("Lead the front page", "Choose the stories that come first, and write the announcement."),
    "library": ("Add books", "Upload PDFs that every reader can then search."),
    "offers": ("Give discounts", "Codes for up to 30% off or 31 free days. Never a loss, and never a sale for everybody."),
}

# An admin's reach. A superuser's is set by the forms themselves.
MOST_DAYS = 31
MOST_PERCENT = 30
MOST_USES = 100

STORY_SETTINGS = ("announcement", "featured")


def tidy(powers) -> list:
    """The known powers among these, in our order. ValueError if any isn't one."""
    if not isinstance(powers, list) or any(p not in POWERS for p in powers if isinstance(p, str)) or not all(isinstance(p, str) for p in powers):
        raise ValueError("Choose from the listed powers.")
    return [p for p in POWERS if p in powers]


def describe() -> list:
    return [{"id": key, "label": label, "help": help} for key, (label, help) in POWERS.items()]

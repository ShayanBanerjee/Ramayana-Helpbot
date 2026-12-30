"""Creates the superuser who sees the dashboard, or gives an existing account that power.

    python scripts/create_superuser.py --email you@example.com
    python scripts/create_superuser.py --email you@example.com --revoke

It asks for the password here in the terminal, so the password is never written to a file, the
shell history or a log. For an existing account, press Enter to keep the current password. Works
straight away; no restart needed. Also the way to reset a forgotten superuser password.
"""
import argparse
import getpass
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

MIN_LENGTH = 12


def ask_password(existing: bool):
    while True:
        password = getpass.getpass("New password (Enter to keep the current one): " if existing else "Password: ")
        if existing and not password:
            return None
        if len(password) < MIN_LENGTH:
            print(f"Use at least {MIN_LENGTH} characters: this account can read every conversation.")
        elif password != getpass.getpass("Again: "):
            print("Those didn't match.")
        else:
            return password


def set_superuser(email: str, name: str, password, revoke: bool = False) -> str:
    """Needs an app context."""
    from src.extensions import db
    from src.models import User

    email = email.strip().lower()
    user = User.query.filter(db.func.lower(User.email) == email).first()
    if revoke:
        if user:
            user.is_superuser = False
            db.session.commit()
        return f"{email} is no longer a superuser (check ADMIN_EMAILS in .env too)."
    if user is None:
        user = User(email=email, name=name, provider="local")
        db.session.add(user)
    user.is_superuser = True
    if password:
        user.set_password(password)
    db.session.commit()
    return f"{email} is a superuser. Log in and open Dashboard in the sidebar."


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", default="Superuser")
    parser.add_argument("--revoke", action="store_true")
    args = parser.parse_args()

    from app import create_app
    from src.config import DevConfig
    from src.extensions import db
    from src.models import User

    class Config(DevConfig):
        SKIP_RAG_INIT = True  # no need to load the models to add an account

    with create_app(Config).app_context():
        exists = User.query.filter(db.func.lower(User.email) == args.email.strip().lower()).first() is not None
        password = None if args.revoke else ask_password(exists)
        print(set_superuser(args.email, args.name, password, args.revoke))


if __name__ == "__main__":
    main()

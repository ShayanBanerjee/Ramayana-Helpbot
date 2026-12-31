import os
from datetime import timedelta

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class BaseConfig:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-me")
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL", "sqlite:///ramayana_helpbot.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Frontend origin OAuth callbacks redirect back to once a session cookie is set.
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.getenv("SESSION_COOKIE_SECURE", "false").lower() == "true"

    # "Remember me": a signed cookie that outlives the browser. It carries the account's session stamp,
    # so a new password or "sign out everywhere" ends it too.
    REMEMBER_COOKIE_NAME = "grantha_remember"
    REMEMBER_COOKIE_DURATION = timedelta(days=30)
    REMEMBER_COOKIE_HTTPONLY = True
    REMEMBER_COOKIE_SAMESITE = "Lax"
    REMEMBER_COOKIE_SECURE = SESSION_COOKIE_SECURE

    # Every request but a PDF upload is a few lines of JSON.
    MAX_CONTENT_LENGTH = 64 * 1024
    MAX_UPLOAD_LENGTH = 25 * 1024 * 1024
    RATE_LIMITS = True

    # How long the dashboard's overview may be shown again before it is counted afresh.
    STATS_CACHE_SECONDS = 20

    GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")
    GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "")

    FACEBOOK_CLIENT_ID = os.getenv("FACEBOOK_CLIENT_ID", "")
    FACEBOOK_CLIENT_SECRET = os.getenv("FACEBOOK_CLIENT_SECRET", "")

    RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID", "")
    RAZORPAY_KEY_SECRET = os.getenv("RAZORPAY_KEY_SECRET", "")
    RAZORPAY_PLAN_ID = os.getenv("RAZORPAY_PLAN_ID", "")
    RAZORPAY_WEBHOOK_SECRET = os.getenv("RAZORPAY_WEBHOOK_SECRET", "")

    # Admin panel access: an allowlist rather than a DB flag, so granting/
    # revoking access is a config change, not a migration. Empty by default
    # — nobody is an admin until this is explicitly set.
    ADMIN_EMAILS = [e.strip().lower() for e in os.getenv("ADMIN_EMAILS", "").split(",") if e.strip()]

    # The superuser, who sees the dashboard. Read through src/superuser.py, which re-reads ENV_FILE
    # when it changes, so that editing .env is enough.
    SUPERUSER_EMAIL = os.getenv("SUPERUSER_EMAIL", "")
    SUPERUSER_PASSWORD = os.getenv("SUPERUSER_PASSWORD", "")
    ENV_FILE = os.path.join(BACKEND_DIR, ".env")

    EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
    RERANKER_MODEL = os.getenv("RERANKER_MODEL", "cross-encoder/ms-marco-MiniLM-L-6-v2")

    CHROMA_DIR = os.getenv("CHROMA_DIR", "./chroma_store")
    CHROMA_COLLECTION = os.getenv("CHROMA_COLLECTION", "ramayana_kb")
    PDF_DIR = os.getenv("PDF_DIR", "./data")

    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
    OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-6-luna")

    RETRIEVAL_K = int(os.getenv("RETRIEVAL_K", "6"))
    RETRIEVAL_FETCH_K = int(os.getenv("RETRIEVAL_FETCH_K", "20"))
    RETRIEVAL_SCORE_THRESHOLD = float(os.getenv("RETRIEVAL_SCORE_THRESHOLD", "0.25"))

    # Answers being written at once, across all readers. Past this, new questions are turned away
    # with a polite "busy" instead of joining a queue nobody can see. Keep it below gunicorn's
    # --threads, so that pages and logins still load when chat is full.
    CHAT_MAX_CONCURRENT = int(os.getenv("CHAT_MAX_CONCURRENT", "12"))

    # How long a ready answer to a common question may be reused, in hours. 0 turns reuse off.
    ANSWER_CACHE_HOURS = float(os.getenv("ANSWER_CACHE_HOURS", "168"))

    # Skips loading the embedding model / Chroma / cross-encoder at app-init
    # time. Tests inject fake RAG components instead, since pulling real ML
    # models over the network has no place in a unit test suite.
    SKIP_RAG_INIT = False


class DevConfig(BaseConfig):
    DEBUG = True


class ProdConfig(BaseConfig):
    """Used by wsgi.py (gunicorn). Debug off; refuses to boot with the
    placeholder SECRET_KEY, since that would make every session cookie forgeable."""
    DEBUG = False

    @classmethod
    def validate(cls):
        if cls.SECRET_KEY in ("", "dev-secret-change-me"):
            raise RuntimeError("Set a real SECRET_KEY in backend/.env before running in production.")


class TestConfig(BaseConfig):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    SECRET_KEY = "test-secret"
    WTF_CSRF_ENABLED = False
    SKIP_RAG_INIT = True
    ADMIN_EMAILS = []
    SUPERUSER_EMAIL = SUPERUSER_PASSWORD = ""
    STATS_CACHE_SECONDS = 0
    RATE_LIMITS = False  # the suite signs up hundreds of people from one address
    GOOGLE_CLIENT_ID = GOOGLE_CLIENT_SECRET = FACEBOOK_CLIENT_ID = FACEBOOK_CLIENT_SECRET = ""
    RAZORPAY_KEY_ID = RAZORPAY_KEY_SECRET = RAZORPAY_PLAN_ID = RAZORPAY_WEBHOOK_SECRET = ""
    ENV_FILE = None  # never the developer's own .env

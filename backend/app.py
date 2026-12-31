import os
import sqlite3
import threading

from dotenv import load_dotenv
from flask import Flask
from flask_cors import CORS
from sqlalchemy import event, inspect, text

from src import security
from src.config import DevConfig
from src.extensions import db, login_manager, oauth
from src.models import User
from src.superuser import sync as sync_superuser


def create_app(config_object=None):
    load_dotenv()

    app = Flask(__name__)
    app.config.from_object(config_object or DevConfig)

    CORS(app, supports_credentials=True, origins=[app.config["FRONTEND_URL"]])

    security.init_app(app)
    db.init_app(app)
    login_manager.init_app(app)
    oauth.init_app(app)
    _register_oauth_providers(app)

    @login_manager.user_loader
    def load_user(user_id):
        # Before trusting any session: an address newly put in .env may belong to an account that
        # somebody else made, and setting its password is what signs them out.
        sync_superuser(only_if_changed=True)
        number, _, stamp = str(user_id).partition(".")
        user = db.session.get(User, int(number)) if number.isdigit() else None
        if user is None or user.disabled:
            return None
        # Sessions from before stamps existed stay valid for readers, but not for an admin, nor after
        # "sign out everywhere".
        if stamp != user.session_stamp and (stamp or user.is_staff or user.session_epoch):
            return None
        return user

    @login_manager.unauthorized_handler
    def unauthorized():
        from flask import jsonify
        return jsonify({"error": "Authentication required"}), 401

    app.extensions["chat_slots"] = threading.BoundedSemaphore(app.config["CHAT_MAX_CONCURRENT"])

    with app.app_context():
        _tune_sqlite()
        db.create_all()
        _add_missing_columns()
        sync_superuser()

    if not app.config.get("SKIP_RAG_INIT"):
        _init_rag(app)

    from src.admin import admin_bp
    from src.auth import auth_bp
    from src.billing import billing_bp
    from src.chat import chat_bp

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(chat_bp, url_prefix="/api")
    app.register_blueprint(admin_bp, url_prefix="/api/admin")
    app.register_blueprint(billing_bp, url_prefix="/api/billing")

    return app


def _tune_sqlite():
    """Lets readers and a writer work at the same time, and has a second writer wait its turn
    instead of failing with "database is locked"."""
    @event.listens_for(db.engine, "connect")
    def on_connect(connection, _record):
        if isinstance(connection, sqlite3.Connection):
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute("PRAGMA busy_timeout=10000")


def _add_missing_columns():
    """create_all() never alters a table that exists, and this project has no migration tool. Adding
    a nullable column is safe to do in place, and is all that has been needed so far."""
    inspector = inspect(db.engine)
    for table in db.metadata.sorted_tables:
        have = {c["name"] for c in inspector.get_columns(table.name)}
        for column in table.columns:
            if column.name not in have:
                kind = column.type.compile(db.engine.dialect)
                db.session.execute(text(f"ALTER TABLE {table.name} ADD COLUMN {column.name} {kind}"))
                db.session.commit()
        for index in table.indexes:  # one added to a column that was already there, too
            index.create(db.engine, checkfirst=True)


def _register_oauth_providers(app):
    if app.config.get("GOOGLE_CLIENT_ID") and app.config.get("GOOGLE_CLIENT_SECRET"):
        oauth.register(
            name="google",
            client_id=app.config["GOOGLE_CLIENT_ID"],
            client_secret=app.config["GOOGLE_CLIENT_SECRET"],
            server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
            client_kwargs={"scope": "openid email profile"},
        )
    if app.config.get("FACEBOOK_CLIENT_ID") and app.config.get("FACEBOOK_CLIENT_SECRET"):
        oauth.register(
            name="facebook",
            client_id=app.config["FACEBOOK_CLIENT_ID"],
            client_secret=app.config["FACEBOOK_CLIENT_SECRET"],
            access_token_url="https://graph.facebook.com/oauth/access_token",
            authorize_url="https://www.facebook.com/dialog/oauth",
            api_base_url="https://graph.facebook.com/",
            client_kwargs={"scope": "email public_profile"},
        )


def _init_rag(app):
    """Loads the embedding model, opens Chroma, and builds the hybrid
    BM25+vector retrieval index once at startup — kept off the request path
    (and off the test suite, via SKIP_RAG_INIT) since it downloads/loads ML
    models and reads the full vector store corpus into memory.
    """
    from src.helper import download_embeddings_model
    from src.retrieval import HybridIndex
    from src.vectorstore import get_chroma_vectorstore

    embedding = download_embeddings_model(app.config["EMBEDDING_MODEL"])
    vectorstore = get_chroma_vectorstore(embedding)
    hybrid_index = HybridIndex(vectorstore, app.config["RERANKER_MODEL"])

    app.extensions["vectorstore"] = vectorstore
    app.extensions["hybrid_index"] = hybrid_index
    threading.Thread(target=hybrid_index.warm_up, name="warm-up", daemon=True).start()


if __name__ == "__main__":
    app = create_app()
    port = int(os.getenv("PORT", "8080"))
    # This machine only: debug mode lets whoever can reach it run code.
    app.run(host=os.getenv("HOST", "127.0.0.1"), port=port, debug=app.config.get("DEBUG", False), threaded=True)

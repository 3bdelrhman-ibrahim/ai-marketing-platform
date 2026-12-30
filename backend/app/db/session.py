from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


_settings = get_settings()
_is_sqlite = _settings.database_url.startswith("sqlite")

engine = create_engine(
    _settings.database_url,
    connect_args={"check_same_thread": False} if _is_sqlite else {},
)

if _is_sqlite:

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from app import models

    Base.metadata.create_all(engine)
    if _is_sqlite:
        try:
            with engine.connect() as conn:
                res_c = conn.exec_driver_sql("PRAGMA table_info(competitors);").fetchall()
                cols_c = [r[1] for r in res_c]
                if "category" not in cols_c:
                    conn.exec_driver_sql("ALTER TABLE competitors ADD COLUMN category VARCHAR(100) DEFAULT 'عام';")
                res_b = conn.exec_driver_sql("PRAGMA table_info(brand_profiles);").fetchall()
                cols_b = [r[1] for r in res_b]
                if "social_profiles" not in cols_b:
                    conn.exec_driver_sql("ALTER TABLE brand_profiles ADD COLUMN social_profiles JSON DEFAULT '[]';")
                conn.commit()
        except Exception:
            pass

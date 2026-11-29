from sqlalchemy import create_engine, inspect, text

from app.core.database import _add_missing_columns


def test_startup_adds_created_by_to_an_old_database(tmp_path):
    # A database created before Sprint 1: the opportunities table has no created_by column.
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY)"))
        conn.execute(text("CREATE TABLE opportunities (id INTEGER PRIMARY KEY, title VARCHAR)"))
        conn.execute(text("INSERT INTO opportunities (title) VALUES ('Old listing')"))

    with engine.begin() as conn:
        assert _add_missing_columns(conn) == ["opportunities.created_by", "users.requested_role"]
        assert _add_missing_columns(conn) == []  # the next start is a no-op

    with engine.connect() as conn:
        assert "created_by" in {c["name"] for c in inspect(conn).get_columns("opportunities")}
        assert "requested_role" in {c["name"] for c in inspect(conn).get_columns("users")}
        row = conn.execute(text("SELECT title, created_by FROM opportunities")).one()
    assert row == ("Old listing", None)  # existing rows are kept, with no owner (treated as crawled)
    engine.dispose()

"""The Alembic migrations in alembic/versions/, run the way the backend start-up runs them."""
from datetime import datetime

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import CheckConstraint, create_engine, inspect, text
from sqlalchemy.exc import IntegrityError

from app.core.database import _alembic_config, run_migrations
from app.models import Base


@pytest.fixture
def engine(tmp_path):
    eng = create_engine(f"sqlite:///{tmp_path / 'migrations.db'}")
    yield eng
    eng.dispose()


def upgrade_to(engine, revision):
    with engine.begin() as conn:
        command.upgrade(_alembic_config(conn), revision)


def model_check_names(table):
    return {c.name for c in Base.metadata.tables[table].constraints if isinstance(c, CheckConstraint)}


def test_empty_database_migrates_to_exactly_the_models(engine):
    with engine.begin() as conn:
        assert run_migrations(conn) is False  # nothing to backfill on a new database

    with engine.connect() as conn:
        # Tables, columns, types, indexes, unique constraints and foreign keys.
        assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []
        # Alembic does not compare CHECK constraints, so compare their names here.
        inspector = inspect(conn)
        for table in Base.metadata.tables:
            in_db = {c["name"] for c in inspector.get_check_constraints(table)}
            assert in_db == model_check_names(table), table


def test_old_database_gets_missing_columns_and_tables(engine):
    # A database created before Sprint 1: only two tables (cut down to the columns the migrations
    # touch), and opportunities has no created_by.
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY)"))
        conn.execute(text(
            "CREATE TABLE opportunities (id INTEGER PRIMARY KEY, title VARCHAR, source_url VARCHAR, source_name VARCHAR)"
        ))
        conn.execute(text("INSERT INTO opportunities (title, source_name) VALUES ('Old listing', 'Old board')"))

    with engine.begin() as conn:
        assert run_migrations(conn) is True  # the seed should give old seeded listings an owner
    with engine.begin() as conn:
        assert run_migrations(conn) is False  # the next start is a no-op

    with engine.connect() as conn:
        inspector = inspect(conn)
        assert "created_by" in {c["name"] for c in inspector.get_columns("opportunities")}
        assert "requested_role" in {c["name"] for c in inspector.get_columns("users")}
        assert set(Base.metadata.tables) <= set(inspector.get_table_names())
        row = conn.execute(text("SELECT title, created_by FROM opportunities")).one()
    assert row == ("Old listing", None)  # existing rows are kept, with no owner (treated as crawled)


def test_duplicate_trackers_are_merged_keeping_the_latest(engine):
    upgrade_to(engine, "0001")  # the schema a pre-migration backend made with create_all
    with engine.begin() as conn:
        conn.execute(text(
            "INSERT INTO users (id, email, hashed_password, full_name, role) "
            "VALUES (1, 's@x.kh', 'x', 'S', 'STUDENT'), (2, 't@x.kh', 'x', 'T', 'STUDENT')"
        ))
        conn.execute(text(
            "INSERT INTO opportunities (id, title, organization, category, location_type, country, "
            "work_format, description, source_url, source_name) "
            "VALUES (1, 'Job', 'Org', 'JOB', 'LOCAL', 'Cambodia', 'ON_SITE', 'd', 'https://x.kh/1', 'Test')"
        ))
        rows = [
            (10, 1, "SAVED", datetime(2026, 12, 1)),
            (11, 1, "APPLIED", datetime(2026, 12, 2)),  # newest for user 1: kept
            (12, 1, "SAVED", datetime(2026, 11, 30)),
            (13, 2, "PREPARING", datetime(2026, 12, 1)),  # only tracker for user 2: kept
        ]
        for tracker_id, user_id, status, updated in rows:
            conn.execute(
                text("INSERT INTO application_trackers (id, user_id, opportunity_id, status, updated_at) "
                     "VALUES (:id, :user, 1, :status, :updated)"),
                {"id": tracker_id, "user": user_id, "status": status, "updated": updated},
            )

    upgrade_to(engine, "0006")  # 0007 drops the table

    with engine.connect() as conn:
        kept = conn.execute(text("SELECT id, status FROM application_trackers ORDER BY id")).all()
    assert kept == [(11, "APPLIED"), (13, "PREPARING")]


def test_new_constraints_reject_bad_rows(engine):
    upgrade_to(engine, "head")
    with engine.begin() as conn:
        conn.execute(text(
            "INSERT INTO users (id, email, hashed_password, full_name, role) VALUES (1, 's@x.kh', 'x', 'S', 'STUDENT')"
        ))
        conn.execute(text(
            "INSERT INTO opportunities (id, title, organization, category, location_type, country, "
            "work_format, description, source_url, source_name) "
            "VALUES (1, 'Job', 'Org', 'JOB', 'LOCAL', 'Cambodia', 'ON_SITE', 'd', 'https://x.kh/1', 'Test')"
        ))

    bad_rows = [
        "INSERT INTO scraper_logs (source_name, status) VALUES ('Test', 'DONE')",
        "INSERT INTO scraper_logs (source_name, status, items_found) VALUES ('Test', 'SUCCESS', -1)",
        "INSERT INTO search_logs (query, results, searched_at) VALUES ('python', -1, '2026-12-01')",
        "UPDATE users SET requested_role = 'admin' WHERE id = 1",
    ]
    for sql in bad_rows:
        with pytest.raises(IntegrityError):
            with engine.begin() as conn:
                conn.execute(text(sql))


def test_downgrade_to_nothing_and_back(engine):
    upgrade_to(engine, "head")
    with engine.begin() as conn:
        command.downgrade(_alembic_config(conn), "base")
    with engine.connect() as conn:
        assert set(inspect(conn).get_table_names()) == {"alembic_version"}
    upgrade_to(engine, "head")
    with engine.connect() as conn:
        assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []


def add_listing(conn, listing_id, source_name="Board A", created_by=None):
    conn.execute(
        text("INSERT INTO opportunities (id, title, organization, category, location_type, country, work_format, "
             "description, source_url, source_name, created_by) "
             "VALUES (:id, 'Job', 'Org', 'JOB', 'LOCAL', 'Cambodia', 'ON_SITE', 'd', :url, :source, :by)"),
        {"id": listing_id, "url": f"https://x.kh/{listing_id}", "source": source_name, "by": created_by},
    )


def add_source(conn, source_id, name):
    conn.execute(
        text("INSERT INTO scraper_sources (id, name, target_url, category, location_type, schedule_interval, "
             "status, parser, max_items) VALUES (:id, :name, 'https://x.kh', 'job', 'local', 'Every 6 hours', "
             "'ACTIVE', 'auto', 20)"),
        {"id": source_id, "name": name},
    )


def test_collections_and_sources_move_to_ids(engine):
    upgrade_to(engine, "0002")
    with engine.begin() as conn:
        conn.execute(text(
            "INSERT INTO users (id, email, hashed_password, full_name, role) VALUES (1, 't@x.kh', 'x', 'T', 'TEACHER')"
        ))
        for listing_id in (1, 2, 3):
            add_listing(conn, listing_id)  # crawled by "Board A"
        add_listing(conn, 4, created_by=1)  # posted by a teacher who typed the same source name
        # 99 does not exist, 1 is repeated and "x" is not a number: all dropped, order kept.
        conn.execute(text("INSERT INTO curated_collections (id, teacher_id, title, opportunity_ids) "
                          "VALUES (1, 1, 'Picks', '3,1,99,1, x'), (2, 1, 'Empty', '')"))
        add_source(conn, 1, "Board A")
        add_source(conn, 2, "Board A")  # same name: becomes "Board A (2)"
        add_source(conn, 3, "Board B")
        conn.execute(text("INSERT INTO scraper_logs (id, source_name, status) "
                          "VALUES (1, 'Board A', 'SUCCESS'), (2, 'Board B', 'ERROR'), (3, 'Deleted board', 'SUCCESS')"))

    upgrade_to(engine, "0007")  # 0008 drops the collection tables

    with engine.connect() as conn:
        items = conn.execute(text("SELECT collection_id, opportunity_id, sort_order FROM collection_items "
                                  "ORDER BY collection_id, sort_order")).all()
        names = conn.execute(text("SELECT name FROM scraper_sources ORDER BY id")).scalars().all()
        listing_links = conn.execute(text("SELECT id, scraper_source_id FROM opportunities ORDER BY id")).all()
        log_links = conn.execute(text("SELECT id, scraper_source_id FROM scraper_logs ORDER BY id")).all()
    assert items == [(1, 3, 0), (1, 1, 1)]
    assert names == ["Board A", "Board A (2)", "Board B"]
    assert listing_links == [(1, 1), (2, 1), (3, 1), (4, None)]  # posted listings are not linked
    assert log_links == [(1, 1), (2, 3), (3, None)]


def test_collection_items_and_source_links_follow_deletes(engine):
    upgrade_to(engine, "0007")
    with engine.begin() as conn:
        conn.execute(text("PRAGMA foreign_keys = ON"))  # how PostgreSQL always behaves
        conn.execute(text(
            "INSERT INTO users (id, email, hashed_password, full_name, role) VALUES (1, 't@x.kh', 'x', 'T', 'TEACHER')"
        ))
        add_source(conn, 1, "Board A")
        for listing_id in (1, 2):
            add_listing(conn, listing_id)
        conn.execute(text("UPDATE opportunities SET scraper_source_id = 1"))
        conn.execute(text("INSERT INTO scraper_logs (source_name, scraper_source_id, status) VALUES ('Board A', 1, 'SUCCESS')"))
        conn.execute(text("INSERT INTO curated_collections (id, teacher_id, title) VALUES (1, 1, 'Picks')"))
        conn.execute(text("INSERT INTO collection_items VALUES (1, 1, 0), (1, 2, 1)"))

        with pytest.raises(IntegrityError):  # a listing that does not exist
            with conn.begin_nested():
                conn.execute(text("INSERT INTO collection_items VALUES (1, 99, 2)"))
        with pytest.raises(IntegrityError):  # the same listing twice
            with conn.begin_nested():
                conn.execute(text("INSERT INTO collection_items VALUES (1, 2, 2)"))
        with pytest.raises(IntegrityError):  # a second source with the same name
            with conn.begin_nested():
                add_source(conn, 2, "Board A")

        conn.execute(text("DELETE FROM opportunities WHERE id = 1"))
        assert conn.execute(text("SELECT opportunity_id FROM collection_items")).scalars().all() == [2]
        conn.execute(text("DELETE FROM scraper_sources WHERE id = 1"))
        assert conn.execute(text("SELECT scraper_source_id FROM opportunities")).scalars().all() == [None]
        assert conn.execute(text("SELECT scraper_source_id FROM scraper_logs")).scalars().all() == [None]
        conn.execute(text("DELETE FROM curated_collections WHERE id = 1"))
        assert conn.execute(text("SELECT COUNT(*) FROM collection_items")).scalar() == 0


def test_downgrade_puts_collection_ids_back_as_text(engine):
    upgrade_to(engine, "0007")
    with engine.begin() as conn:
        conn.execute(text(
            "INSERT INTO users (id, email, hashed_password, full_name, role) VALUES (1, 't@x.kh', 'x', 'T', 'TEACHER')"
        ))
        for listing_id in (1, 2, 3):
            add_listing(conn, listing_id)
        conn.execute(text("INSERT INTO curated_collections (id, teacher_id, title) VALUES (1, 1, 'A'), (2, 1, 'B')"))
        conn.execute(text("INSERT INTO collection_items VALUES (1, 3, 0), (1, 1, 1)"))
    with engine.begin() as conn:
        command.downgrade(_alembic_config(conn), "0002")
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT id, opportunity_ids FROM curated_collections ORDER BY id")).all()
    assert rows == [(1, "3,1"), (2, "")]


# PR-12 (test plan: docs/testing/post-review-test-plan.md)
def test_0009_existing_listings_stay_approved(engine):
    upgrade_to(engine, "0008")
    with engine.begin() as conn:
        add_listing(conn, 1)
    upgrade_to(engine, "head")
    with engine.begin() as conn:
        assert conn.execute(text("SELECT review_status, review_note, reviewed_at FROM opportunities")).all() == [
            ("approved", None, None)
        ]
        add_listing(conn, 2)  # rows written without the column (e.g. old code) are live too
        assert conn.execute(text("SELECT review_status FROM opportunities WHERE id = 2")).scalar() == "approved"
        with pytest.raises(IntegrityError):
            with conn.begin_nested():
                conn.execute(text("UPDATE opportunities SET review_status = 'maybe' WHERE id = 1"))


# SR-09 (test plan: docs/testing/scheduled-retrieval-test-plan.md)
def test_0010_sources_get_a_schedule_mode(engine):
    upgrade_to(engine, "0009")
    with engine.begin() as conn:
        for sid, name, interval in [(1, "Daily feed", "Daily"), (2, "Hand only", "Manual Only"), (3, "Six", "every 6 hours")]:
            conn.execute(
                text("INSERT INTO scraper_sources (id, name, target_url, category, location_type, schedule_interval, "
                     "status, parser, max_items) VALUES (:id, :name, 'https://x.kh', 'job', 'local', :iv, 'ACTIVE', 'auto', 20)"),
                {"id": sid, "name": name, "iv": interval},
            )
        conn.execute(text("INSERT INTO scraper_logs (source_name, status, items_found, new_items, duplicates) "
                          "VALUES ('Daily feed', 'SUCCESS', 1, 1, 0)"))
    upgrade_to(engine, "head")
    with engine.begin() as conn:
        assert conn.execute(text("SELECT id, schedule_mode, schedule_interval FROM scraper_sources ORDER BY id")).all() == [
            (1, "scheduled", "Daily"), (2, "manual", "Manual Only"), (3, "scheduled", "every 6 hours")
        ]
        assert conn.execute(text("SELECT triggered_by FROM scraper_logs")).scalar() == "manual"
        for bad in ("UPDATE scraper_sources SET schedule_mode = 'sometimes' WHERE id = 1",
                    "UPDATE scraper_logs SET triggered_by = 'robot'"):
            with pytest.raises(IntegrityError):
                with conn.begin_nested():
                    conn.execute(text(bad))
    upgrade_to(engine, "head")  # no-op
    with engine.begin() as conn:
        command.downgrade(_alembic_config(conn), "0009")
    with engine.begin() as conn:
        assert conn.execute(text("SELECT schedule_interval FROM scraper_sources ORDER BY id")).scalars().all() == [
            "Daily", "Manual Only", "every 6 hours"
        ]


def test_0011_crawled_listings_can_be_hidden(engine):
    upgrade_to(engine, "0010")
    with engine.begin() as conn:
        add_listing(conn, 1)
    upgrade_to(engine, "head")
    with engine.begin() as conn:
        conn.execute(text("UPDATE opportunities SET review_status = 'hidden' WHERE id = 1"))
        assert conn.execute(text("SELECT review_status FROM opportunities WHERE id = 1")).scalar() == "hidden"
        with pytest.raises(IntegrityError):
            with conn.begin_nested():
                conn.execute(text("UPDATE opportunities SET review_status = 'maybe' WHERE id = 1"))
    with engine.begin() as conn:
        command.downgrade(_alembic_config(conn), "0010")
    with engine.connect() as conn:
        assert conn.execute(text("SELECT review_status FROM opportunities WHERE id = 1")).scalar() == "approved"
    with engine.begin() as conn:
        with pytest.raises(IntegrityError):
            with conn.begin_nested():
                conn.execute(text("UPDATE opportunities SET review_status = 'hidden' WHERE id = 1"))


# RQ-09 (test plan: docs/testing/role-request-queue-test-plan.md)
def test_0008_drops_curated_tables(engine):
    upgrade_to(engine, "0007")
    with engine.begin() as conn:
        conn.execute(text(
            "INSERT INTO users (id, email, hashed_password, full_name, role) VALUES (1, 't@x.kh', 'x', 'T', 'TEACHER')"
        ))
        add_listing(conn, 1)
        conn.execute(text("INSERT INTO curated_collections (id, teacher_id, title) VALUES (1, 1, 'Picks')"))
        conn.execute(text("INSERT INTO collection_items VALUES (1, 1, 0)"))
    upgrade_to(engine, "head")
    with engine.connect() as conn:
        tables = set(inspect(conn).get_table_names())
        assert not {"curated_collections", "collection_items"} & tables
        assert conn.execute(text("SELECT COUNT(*) FROM opportunities")).scalar() == 1  # listings stay
    with engine.begin() as conn:
        command.downgrade(_alembic_config(conn), "0007")
    with engine.connect() as conn:
        tables = set(inspect(conn).get_table_names())
        assert {"curated_collections", "collection_items"} <= tables
        assert conn.execute(text("SELECT COUNT(*) FROM curated_collections")).scalar() == 0


# US-07 (test plan: docs/testing/student-verify-cv-test-plan.md)
def test_people_who_signed_up_before_verification_count_as_verified(engine):
    upgrade_to(engine, "0004")
    with engine.begin() as conn:
        conn.execute(text(
            "INSERT INTO users (id, email, hashed_password, full_name, role, created_at) "
            "VALUES (1, 'old@x.kh', 'x', 'O', 'STUDENT', '2026-01-05 08:00:00'), "
            "(2, 'nodate@x.kh', 'x', 'N', 'STUDENT', NULL)"
        ))

    upgrade_to(engine, "head")
    with engine.begin() as conn:
        conn.execute(text(
            "INSERT INTO users (id, email, hashed_password, full_name, role) VALUES (3, 'new@x.kh', 'x', 'N', 'STUDENT')"
        ))
    upgrade_to(engine, "head")  # a later start: nothing to do, so the new user stays unverified

    with engine.connect() as conn:
        rows = dict(conn.execute(text("SELECT email, email_verified_at FROM users")).all())
    assert str(rows["old@x.kh"]).startswith("2026-01-05")  # verified "since sign-up"
    assert rows["nodate@x.kh"] is not None
    assert rows["new@x.kh"] is None  # people who sign up after the update must verify


def test_crawled_listings_become_unique_per_url_keeping_the_oldest(engine):
    upgrade_to(engine, "0004")
    with engine.begin() as conn:
        conn.execute(text(
            "INSERT INTO users (id, email, hashed_password, full_name, role) VALUES (1, 's@x.kh', 'x', 'S', 'STAFF')"
        ))
        add_listing(conn, 1)
        conn.execute(text("UPDATE opportunities SET source_url = 'https://x.kh/same' WHERE id = 1"))
        for listing_id, created_by in ((2, None), (3, 1), (4, 1)):  # 2 is a crawled duplicate; 3 and 4 are posts
            add_listing(conn, listing_id, created_by=created_by)
            conn.execute(text("UPDATE opportunities SET source_url = 'https://x.kh/same' WHERE id = :id"),
                         {"id": listing_id})

    upgrade_to(engine, "head")

    with engine.connect() as conn:
        assert conn.execute(text("SELECT id FROM opportunities ORDER BY id")).scalars().all() == [1, 3, 4]
    with pytest.raises(IntegrityError):  # a second crawled row with the same URL
        with engine.begin() as conn:
            add_listing(conn, 5)
            conn.execute(text("UPDATE opportunities SET source_url = 'https://x.kh/same' WHERE id = 5"))

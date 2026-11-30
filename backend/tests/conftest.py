import os

os.environ.setdefault("INVENTAIRE_DEV", "1")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import config  # noqa: E402
import main  # noqa: E402
from main import app  # noqa: E402


@pytest.fixture
def client(tmp_path, monkeypatch):
    fresh_db_path = tmp_path / "test.db"
    monkeypatch.setattr(config, "DB_PATH", str(fresh_db_path))
    main.reset_auth_failures()
    with TestClient(app) as client_with_lifespan_started:
        yield client_with_lifespan_started


@pytest.fixture
def token(client):
    resp = client.post("/auth", json={"passphrase": config.PASSPHRASE})
    return resp.json()["token"]


@pytest.fixture
def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}

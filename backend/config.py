import os
from collections.abc import Mapping

_THROWAWAY_DEV_PASSPHRASE = "chalet"
_THROWAWAY_DEV_TOKEN = "dev-token"
_VITE_DEV_SERVER_ORIGIN = "http://localhost:5173"


def load_secrets(
    env: Mapping[str, str],
) -> tuple[str | None, str | None]:
    dev_mode = env.get("INVENTAIRE_DEV") == "1"
    passphrase = env.get("INVENTAIRE_PASSPHRASE") or (
        _THROWAWAY_DEV_PASSPHRASE if dev_mode else None
    )
    token = env.get("INVENTAIRE_TOKEN") or (_THROWAWAY_DEV_TOKEN if dev_mode else None)
    return passphrase, token


PASSPHRASE, TOKEN = load_secrets(os.environ)


def require_secrets() -> None:
    missing = [
        name
        for name, value in (("INVENTAIRE_PASSPHRASE", PASSPHRASE), ("INVENTAIRE_TOKEN", TOKEN))
        if not value
    ]
    if missing:
        raise RuntimeError(
            f"{' and '.join(missing)} must be set (or INVENTAIRE_DEV=1 for local dev)."
        )


DB_PATH = os.environ.get("INVENTAIRE_DB", "inventaire.db")

ALLOWED_ORIGINS = os.environ.get("INVENTAIRE_ALLOWED_ORIGINS", _VITE_DEV_SERVER_ORIGIN).split(",")

ALLOWED_ORIGIN_REGEX = os.environ.get("INVENTAIRE_ALLOWED_ORIGIN_REGEX")

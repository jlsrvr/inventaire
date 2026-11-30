import datetime

UTC = datetime.timezone.utc

MAX_CLIENT_CLOCK_AHEAD_OF_SERVER = datetime.timedelta(hours=1)


def to_utc(value: datetime.datetime) -> datetime.datetime:
    is_legacy_naive_value_assumed_utc = value.tzinfo is None
    if is_legacy_naive_value_assumed_utc:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def parse(value: str) -> datetime.datetime:
    return to_utc(datetime.datetime.fromisoformat(value))


def to_js_iso_string(value: datetime.datetime) -> str:
    return to_utc(value).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def now() -> datetime.datetime:
    return datetime.datetime.now(UTC)


def clamp_to_server_time(
    value: datetime.datetime,
) -> datetime.datetime:
    current = now()
    if to_utc(value) > current + MAX_CLIENT_CLOCK_AHEAD_OF_SERVER:
        return current
    return value

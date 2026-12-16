from __future__ import annotations

import csv
from datetime import date, timedelta
from pathlib import Path
from typing import Iterable, Sequence
import numpy as np
from faker import Faker

SEED = 42
START_DATE = date(2026, 1, 1)
END_DATE = date(2026, 12, 31)
ALL_2026_DATES = [START_DATE + timedelta(days=i) for i in range(365)]

INDONESIAN_HOLIDAYS_2026 = {
    date(2026, 1, 1): "Tahun Baru Masehi",
    date(2026, 1, 16): "Isra Mikraj",
    date(2026, 2, 17): "Tahun Baru Imlek",
    date(2026, 3, 19): "Hari Suci Nyepi",
    date(2026, 3, 21): "Idul Fitri Hari 1",
    date(2026, 3, 22): "Idul Fitri Hari 2",
    date(2026, 4, 3): "Wafat Isa Almasih",
    date(2026, 5, 1): "Hari Buruh Internasional",
    date(2026, 5, 14): "Kenaikan Isa Almasih",
    date(2026, 5, 27): "Idul Adha",
    date(2026, 6, 1): "Hari Lahir Pancasila",
    date(2026, 6, 16): "Tahun Baru Islam",
    date(2026, 8, 17): "Hari Kemerdekaan RI",
    date(2026, 8, 25): "Maulid Nabi Muhammad",
    date(2026, 12, 25): "Hari Raya Natal",
}


def make_rng(seed: int = SEED) -> tuple[np.random.Generator, Faker]:
    rng = np.random.default_rng(seed)
    fake = Faker("id_ID")
    Faker.seed(seed)
    return rng, fake


def write_csv(path: Path, columns: Sequence[str], rows: Iterable[Sequence[object]]) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(columns)
        for row in rows:
            writer.writerow(["" if v is None else v for v in row])
            count += 1
    return count

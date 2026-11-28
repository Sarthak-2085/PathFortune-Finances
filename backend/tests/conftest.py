"""Use a disposable SQLite database before importing any application modules."""

import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

_test_directory = TemporaryDirectory(prefix="pathfortune-tests-")
_test_database = Path(_test_directory.name) / "test.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_test_database}"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

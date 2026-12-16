import argparse
import os
import sqlite3
import stat
from datetime import datetime, timedelta, timezone
from pathlib import Path

GATEWAY_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.getenv("OQTHERA_DATA_DIR", str(GATEWAY_DIR / "data"))).expanduser().resolve()
DATABASE_PATH = DATA_DIR / "oqthera.sqlite3"
BACKUP_DIR = Path(os.getenv("OQTHERA_BACKUP_DIR", str(GATEWAY_DIR / "backups"))).expanduser().resolve()
BACKUP_RETENTION_DAYS = 30


def create_backup(database_path: Path, backup_dir: Path) -> Path:
    if not database_path.is_file():
        raise FileNotFoundError(f"OQTHERA database not found: {database_path}")
    backup_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    if stat.S_IMODE(backup_dir.stat().st_mode) & 0o077:
        raise PermissionError("OQTHERA backup directory must not be accessible to group or other users (chmod 700).")
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    destination_path = backup_dir / f"oqthera-results-{timestamp}.sqlite3"
    temporary_path = destination_path.with_suffix(".tmp")
    source = sqlite3.connect(database_path, timeout=30)
    destination = sqlite3.connect(temporary_path, timeout=30)
    try:
        source.backup(destination)
        destination.execute(
            "DELETE FROM identification_jobs WHERE status NOT IN ('completed','failed')"
        )
        destination.commit()
    except sqlite3.Error:
        temporary_path.unlink(missing_ok=True)
        raise
    finally:
        destination.close()
        source.close()
    temporary_path.chmod(0o600)
    temporary_path.replace(destination_path)
    cutoff = datetime.now(timezone.utc) - timedelta(days=BACKUP_RETENTION_DAYS)
    for existing in backup_dir.glob("oqthera-results-*.sqlite3"):
        modified = datetime.fromtimestamp(existing.stat().st_mtime, timezone.utc)
        if modified < cutoff:
            existing.unlink()
    return destination_path


def restore_backup(backup_path: Path, destination_path: Path) -> Path:
    if not backup_path.is_file():
        raise FileNotFoundError(f"OQTHERA backup not found: {backup_path}")
    destination_path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    if stat.S_IMODE(destination_path.parent.stat().st_mode) & 0o077:
        raise PermissionError("OQTHERA data directory must not be accessible to group or other users (chmod 700).")
    temporary_path = destination_path.with_name(destination_path.name + ".restore.tmp")
    source = sqlite3.connect(f"{backup_path.resolve().as_uri()}?mode=ro", uri=True, timeout=30)
    destination = sqlite3.connect(temporary_path, timeout=30)
    try:
        integrity = source.execute("PRAGMA integrity_check").fetchone()
        if not integrity or integrity[0] != "ok":
            raise sqlite3.DatabaseError("Backup integrity check failed.")
        tables = {
            row[0]
            for row in source.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        if "identification_jobs" not in tables:
            raise sqlite3.DatabaseError("Backup does not contain OQTHERA identification results.")
        source.backup(destination)
        destination.commit()
    except Exception:
        temporary_path.unlink(missing_ok=True)
        raise
    finally:
        destination.close()
        source.close()
    temporary_path.chmod(0o600)
    destination_path.with_name(destination_path.name + "-wal").unlink(missing_ok=True)
    destination_path.with_name(destination_path.name + "-shm").unlink(missing_ok=True)
    temporary_path.replace(destination_path)
    return destination_path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Back up or restore OQTHERA identification results.")
    parser.add_argument("command", choices=("backup", "restore"), nargs="?", default="backup")
    parser.add_argument("backup_file", nargs="?", type=Path)
    args = parser.parse_args()
    if args.command == "backup":
        print(create_backup(DATABASE_PATH, BACKUP_DIR))
    else:
        if args.backup_file is None:
            parser.error("restore requires the backup file path")
        print(restore_backup(args.backup_file, DATABASE_PATH))

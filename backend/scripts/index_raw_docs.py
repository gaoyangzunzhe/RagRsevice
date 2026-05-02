from __future__ import annotations

from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.app.services.document_index_service import index_raw_docs


def main() -> None:
    summary = index_raw_docs()
    print(
        "indexed "
        f"files={summary.files_processed} "
        f"chunks={summary.chunks_created} "
        f"vectors={summary.vectors_upserted}"
    )


if __name__ == "__main__":
    main()

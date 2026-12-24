"""Run with python tests/test_mbtiles.py after installing the comparison dependencies."""
import gzip
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
import zlib

import mapbox_vector_tile

TOOL = Path(__file__).resolve().parents[1] / "tools" / "mbtiles.py"


class HistoricalMap(unittest.TestCase):
    def test_fixture(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)

            def run(*args, check=True):
                return subprocess.run([sys.executable, TOOL, *args], cwd=folder,
                                      check=check, capture_output=True, text=True)

            vector = mapbox_vector_tile.encode({
                "name": "transportation_name",
                "features": [{"geometry": "LINESTRING (1900 2000, 2100 2200)",
                              "properties": {"name": "Pike Street"}}]
            }, default_options={"y_coord_down": True})
            for data in (gzip.compress(vector), zlib.compress(vector), vector):
                source = folder / "test.mbtiles"
                with sqlite3.connect(source) as db:
                    db.executescript("""
                    CREATE TABLE metadata (name, value);
                    INSERT INTO metadata VALUES ('format','pbf');
                    CREATE TABLE tiles (zoom_level, tile_column, tile_row, tile_data);
                    """)
                    db.execute("INSERT INTO tiles VALUES (14,2624,?,?)", (16383-5721, data))
                db.close()
                self.assertIn("pbf", run("inspect", source).stdout)
                result = folder / "historical.json"
                run("compare", source, result)
                out = json.loads(result.read_text())
                self.assertEqual(out["sharedNames"], ["PIKE ST"])
                first, last = out["lines"][0][1]
                self.assertTrue(first[0] > last[0] and first[1] < last[1])
                self.assertNotEqual(run("compare", source, result, check=False).returncode, 0)
                result.unlink()
                source.unlink()

    def test_parts(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            source, parts, copy = (folder / name for name in ("original", "parts", "copy"))
            source.write_bytes(b"0" * 25_000_001)
            subprocess.run([sys.executable, TOOL, "split", source, parts], check=True)
            subprocess.run([sys.executable, TOOL, "join", parts, copy], check=True)
            self.assertEqual(source.read_bytes(), copy.read_bytes())
            (parts / "00001.part").write_bytes(b"x")
            failed = subprocess.run([sys.executable, TOOL, "join", parts, folder / "error"], capture_output=True)
            self.assertNotEqual(failed.returncode, 0)
            self.assertFalse((folder / "error").exists())


if __name__ == "__main__":
    unittest.main()

# Compare a historical Seattle map

Use these commands from the checkout root to compare a local OpenMapTiles vector MBTiles archive with `data/streets.json`. The tool opens SQLite read-only and refuses to overwrite an existing output. It never updates the game's street data. The test suite uses synthetic tiles. An actual archive's vintage, coverage and layer schema still need verification.

## Inspect the archive

Python 3.12 with SQLite is sufficient to list metadata and zoom levels. Replace the example filename with the path to your copy.

```sh
python tools/mbtiles.py inspect Seattle.mbtiles
```

Check for Seattle coverage and a vector format such as `pbf`. Check attribution and the release date against the source documentation. A schema version alone does not date the street network.

## Create a small comparison file

Use a Python virtual environment with these dependencies.

```sh
python -m pip install mapbox-vector-tile==2.3.0 shapely==2.2.0
python tools/mbtiles.py compare Seattle.mbtiles historical-seattle.json
```

To use a specific stored zoom, append `--zoom 14`. The default is the highest available zoom through 16. If a zoom has no named lines in the study area, inspect the available levels and try another. A request touching more than 1,024 tiles is rejected. Gzip, zlib and uncompressed Mapbox vector tiles are supported.

The output includes the source filename, selected metadata, zoom and bounds in west, south, east, north order. Each record in `lines` is a pair of the original name and an array of latitude-longitude pairs. The tool converts standard MBTiles TMS rows to XYZ, clips tile buffers and keeps named lines in the `transportation_name` and `transportation` layers. Lines are tile fragments. Multiple features may describe one road.

The lists `archiveOnly`, `currentOnly` and `sharedNames` compare uppercase names after removing punctuation and abbreviating common street types and directions. These are investigation leads. Differences may reflect the source date, label simplification, abbreviations, duplicate features, coverage or pedestrian filtering. Shared names do not establish geometric agreement. Verify alignment and date before proposing a correction. Preserve the archive's license and attribution when sharing a derived extract, including OpenMapTiles and OpenStreetMap notices where applicable.

## Transfer larger files

Prefer the smaller regional JSON for a street comparison. When the full archive is necessary and redistribution is permitted, close any database editor first and use a self-contained archive without a pending SQLite write-ahead log. Splitting and joining require only Python's standard library.

```sh
python tools/mbtiles.py split Seattle.mbtiles upload-parts
```

The output directory must be new. Each numbered `.part` file is at most 25,000,000 bytes. Transfer every part and `parts.json` using a supported file transfer channel. Keep the names unchanged and place everything in one directory on the receiving machine. Reassemble with the following commands.

```sh
python tools/mbtiles.py join upload-parts restored.mbtiles
python tools/mbtiles.py inspect restored.mbtiles
```

The join checks each SHA-256 digest against the manifest before creating the output. Keep temporary storage and free disk space available for two full copies during reassembly. Digests detect transfer errors and do not authenticate an untrusted source.

## Validate the tool

```sh
python tests/test_mbtiles.py
```

The generated fixture exercises the three compression formats, TMS coordinate orientation, name matching, overwrite protection, a multi-part round trip and corrupt-part rejection.

## Browser comparison

The optional in-game reader passes the selected file to a dedicated worker. SQLite WebAssembly reads pages from file slices with read-only access. It does not upload the archive. The worker checks Seattle tiles at zoom 14, then progressively lower zooms through 11 if needed, and reports the number of names in common with the municipal street list. This lightweight check uses feature bounding boxes, so counts near the coverage edge can differ from the Python tool's clipped geometry. It cannot certify precise street placement. The worker exits after a result or 90 seconds. Use the Python tool for a full mismatch list, different zooms or archives that need more time.

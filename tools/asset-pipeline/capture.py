"""Capture the editable Three.js rig from a local Vite development server."""

import base64
import os
from pathlib import Path
import sys
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


def capture(server):
    url = urlparse(server)
    if url.hostname not in ('localhost', '127.0.0.1', '::1'):
        raise ValueError('Use the local Vite development server.')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        try:
            page = browser.new_page()
            page.on('console', lambda msg: print(msg.type, msg.text))
            page.route('**/rig.capture', lambda r: r.fulfill(
                content_type='text/html', body='<title>Rig capture</title>',
            ))
            page.goto(server.rstrip('/') + '/rig.capture')
            payload = page.evaluate(
                "async()=>(await import('/tools/asset-pipeline/snapshot.mjs')).snapshot()"
            )
            model = base64.b64decode(payload, validate=True)
            if model[:4] != b'glTF':
                raise ValueError('Exporter did not produce a GLB')
            work = Path(__file__).resolve().parent / '.work'
            work.mkdir(exist_ok=True)
            out = work / 'kestrel-input.glb'
            out.write_bytes(model)
            print(out, len(model), 'bytes')
        finally:
            browser.close()


if __name__ == '__main__':
    capture(sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5173')

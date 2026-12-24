"""Load the actual Blender delivery GLB through the game's Three loader."""

import os
from pathlib import Path
import sys
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


def check(server):
    if urlparse(server).hostname not in ('localhost', '127.0.0.1', '::1'):
        raise ValueError('Use the local Vite development server.')
    work = Path(__file__).resolve().parents[1] / 'asset-pipeline' / '.work'
    with sync_playwright() as pw:
        args = ['--enable-gpu', '--use-angle=metal'] if sys.platform == 'darwin' else []
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=args)
        try:
            page = browser.new_page(viewport={'width': 900, 'height': 1080})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.route('**/rig.check', lambda r: r.fulfill(
                content_type='text/html', body='<body style="margin:0"></body>',
            ))
            page.route('**/kestrel.validation.glb', lambda r: r.fulfill(
                content_type='model/gltf-binary', path=work / 'Kestrel.meshopt.glb',
            ))
            page.goto(server.rstrip('/') + '/rig.check')
            print(page.evaluate("async()=>(await import('/tools/validation/armor.mjs')).verify()"))
            page.screenshot(path=work / 'Kestrel-three.png')
            if errors:
                raise AssertionError(errors)
        finally:
            browser.close()


if __name__ == '__main__':
    check(sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5173')

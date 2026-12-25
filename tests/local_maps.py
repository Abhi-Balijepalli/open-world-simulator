"""Exercise both selected Seattle source files in a fresh Vite browser context.

    python tests/local_maps.py ~/Downloads [http://127.0.0.1:5173/]

The source files stay outside the repository. See docs/geographic-controls.md.
"""

import argparse
import hashlib
import os
from pathlib import Path
import re
import sys

from playwright.sync_api import expect, sync_playwright

ARCHIVE = 'osm-2020-02-10-v3.11_washington_seattle.mbtiles'
OUTLINES = 'Building_Outlines_2023_5657338237509859677.zip'


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def check(page, folder):
    def layer():
        page.wait_for_function('window.sim && document.querySelector("#alt").textContent')
        page.keyboard.press('p')
        page.locator('[data-page="Local maps"]').click()
        active = page.locator('#layerName').inner_text()
        # Source order is stable. Even after filtering, both layouts have at
        # least 5,000 central records, followed by the shared northern layer.
        summary = page.evaluate("""() => ({
          count:sim.buildings.length, tallest:Math.max(...sim.buildings.map(b=>b.h)),
          aliases:document.querySelector('#streetNames').options.length,
          central:sim.buildings.slice(0,5000).filter(b=>b.finish||b.roofTint).length,
          north:sim.buildings.slice(-34000).filter(b=>b.finish||b.roofTint).length,
          webgl:!sim.renderer.getContext().isContextLost()
        })""")
        print(active, summary, flush=True)
        assert summary['tallest'] > 250 and summary['aliases'] == 757 and summary['webgl']
        return active, summary

    start = layer()
    assert 'Bundled Seattle' in start[0] and '41,358' in start[0]
    assert start[1]['count'] > 40_000
    assert start[1]['central'] > 0 and start[1]['north'] > 0
    info = page.locator('#mapStatus')
    page.locator('#mbtiles').set_input_files(folder / ARCHIVE)
    expect(page.locator('#mbtiles')).to_be_enabled(timeout=95_000)
    assert re.search(r'12 Seattle tiles at zoom 14 .*230 of 287', info.inner_text()), info.inner_text()
    print(info.inner_text(), flush=True)
    page.locator('#zip').set_input_files(folder / OUTLINES)
    expect(page.locator('#zip')).to_be_enabled(timeout=30_000)
    assert re.search(
        r'4,773 outlines .* 0 supplied heights .* 2,221 matched heights .* 416 retained tower parts',
        info.inner_text(),
    ), info.inner_text()
    print(info.inner_text(), flush=True)
    with page.expect_navigation():
        page.locator('#applyLayer').click()
    applied = layer()
    assert OUTLINES in applied[0] and '5,189' in applied[0] and applied[1]['count'] < start[1]['count']
    assert '34,818 northern outlines' in applied[0] and applied[1]['count'] > 39_000
    assert applied[1]['central'] == 0 and applied[1]['north'] == start[1]['north']
    page.reload()
    assert layer() == applied

    # An invalid second import cannot displace the last good layer.
    page.locator('#zip').set_input_files(
        {'name': 'invalid.zip', 'mimeType': 'application/zip', 'buffer': b'invalid'}
    )
    expect(info).to_have_text(re.compile(r'Unable to read ZIP'))
    expect(page.locator('#applyLayer')).to_be_hidden()
    page.reload()
    assert layer() == applied
    with page.expect_navigation():
        page.locator('#restoreLayer').click()
    assert layer() == start
    page.locator('#resume').click()
    page.keyboard.press('m')
    page.locator('#streetSearch').fill('Mountains-to-Sound Trail')
    page.locator('#streetGo').click()
    expect(page.locator('#poi')).to_contain_text('MOUNTAINS TO SOUND TRL')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('url', nargs='?', default='http://127.0.0.1:5173/')
    args = parser.parse_args()
    paths = [args.folder / file for file in (OUTLINES, ARCHIVE)]
    before = [digest(path) for path in paths]
    with sync_playwright() as pw:
        flags = ['--enable-gpu']
        if sys.platform == 'darwin':
            flags.extend(['--use-angle=metal', '--ignore-gpu-blocklist'])
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=flags)
        page = browser.new_page(locale='en-US', viewport={'width': 1280, 'height': 800})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script("localStorage.setItem('emerald.settings','[0,5,true,0]')")
        page.goto(args.url.rstrip('/') + '/?qa')
        check(page, args.folder)
        assert not errors, errors
        browser.close()
    assert before == [digest(path) for path in paths]
    print('Search, import, reload, invalid-file protection, restore and both file hashes passed.')

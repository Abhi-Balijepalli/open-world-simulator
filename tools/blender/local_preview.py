"""Render read-only GLB pose studies into the ignored test-results directory.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/blender/local_preview.py \
    -- --views front

The model should face glTF +Z with +Y up. Source materials and animations
are imported intact. The script never writes a model or saves a .blend.
"""

import argparse
import hashlib
import json
from math import cos, pi, sin
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio import finish, render, studio

ROOT = Path(__file__).resolve().parents[2]
LOCAL = ROOT / '.tools' / 'local-suits' / 'DeltaPilot.glb'
OUTPUT = ROOT / 'test-results'
VIEWS = {
    'front': ((0.30, -1, 0.065), 76, 0.72),
    'back': ((-0.35, 1, 0.10), 76, 0.72),
    'helmet': ((-0.48, -1, 0.13), 88, 1.0),
    'flight': ((1.35, -1, -0.16), 54, 1.6),
}


def metadata(path):
    """Read creator notices and original clip names before Blender renames anything."""
    with path.open('rb') as source:
        magic, version, size, length, kind = struct.unpack('<4sIII4s', source.read(20))
        if (magic, version, size, kind) != (b'glTF', 2, path.stat().st_size, b'JSON'):
            raise ValueError('Expected a binary glTF 2.0 file')
        if length > size - 20:
            raise ValueError('Invalid JSON chunk length')
        doc = json.loads(source.read(length))
    for collection in ('buffers', 'images'):
        for resource in doc.get(collection, []):
            if 'uri' in resource and not resource['uri'].startswith('data:'):
                raise ValueError('Use a self-contained GLB with embedded images and buffers')
    return {
        'source': path.name,
        'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        'asset': doc['asset'],
        'materials': [item.get('name') for item in doc.get('materials', [])],
        'clips': [item.get('name') for item in doc.get('animations', [])],
        'extensions': doc.get('extensionsUsed', []),
        'poses': {},
    }


def set_pose(scene, clip, phase):
    """Use the importer's per-object action slots and normalized clip time."""
    frame = 0.0
    found = False
    for obj in scene.objects:
        ad = obj.animation_data
        if not ad or not ad.nla_tracks:
            continue
        ad.action = None
        for track in ad.nla_tracks:
            track.mute = True
            if track.name != clip:
                continue
            strip = track.strips[0]
            ad.action = strip.action
            ad.action_slot = strip.action_slot
            start, stop = ad.action.frame_range
            frame = start + phase * (stop - start)
            found = True
    if clip and not found:
        raise ValueError(f'No imported animation track named {clip!r}')
    scene.frame_set(int(frame), subframe=frame - int(frame))
    return frame / scene.render.fps


def geometry(objects):
    """Sample the actual skinned vertices of the evaluated pose."""
    graph = bpy.context.evaluated_depsgraph_get()
    points = []
    triangles = 0
    for obj in objects:
        mesh = obj.evaluated_get(graph)
        vertices = np.empty((len(mesh.data.vertices), 3), dtype=np.float32)
        mesh.data.vertices.foreach_get('co', vertices.ravel())
        matrix = np.asarray(mesh.matrix_world)
        points.append(vertices @ matrix[:3, :3].T + matrix[:3, 3])
        triangles += len(mesh.data.loop_triangles)
    return np.concatenate(points), triangles


def softboxes(scene, center, height):
    """Balanced strip reflections and a broad, slightly warm key."""
    for name, position, power, size, rgb in (
        ('Key', (-1.2, -1.35, 1.2), 47, (1.15, 1.65), (1, 0.87, 0.72)),
        ('Fill', (1.05, -1.1, 0.14), 16, (0.36, 1.48), (0.78, 0.86, 1)),
        ('Edge', (1.05, 0.92, 0.64), 42, (0.23, 1.54), (1, 0.77, 0.55)),
        ('Back', (-0.72, 1.34, 0.35), 28, (0.84, 1.23), (0.75, 0.85, 1)),
        ('Top', (0, 0.02, 1.2), 23, (0.84, 0.52), (1, 0.94, 0.88)),
    ):
        light = bpy.data.lights.new(name, 'AREA')
        light.shape = 'RECTANGLE'
        light.size, light.size_y = (s * height for s in size)
        light.energy = 1.32 * power * height**2
        light.color = rgb
        obj = bpy.data.objects.new(name, light)
        scene.collection.objects.link(obj)
        obj.location = Vector(center) + Vector(position) * height
        obj.rotation_euler = (Vector(center) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def backdrop(scene, center, height, base):
    """Matte infinity sweep for both front and back views."""
    path = [(3.25 + 0.72 * sin(i * pi / 24), 0.72 * (1 - cos(i * pi / 24))) for i in range(13)]
    path.append((3.97, 3.5))
    path.insert(0, (-6.0, 0.0))
    vertices = [(height * x, height * y, height * z) for y, z in path for x in (-5, 5)]
    faces = [(i, i + 1, i + 3, i + 2) for i in range(0, len(vertices) - 2, 2)]
    mesh = bpy.data.meshes.new('Studio sweep')
    mesh.from_pydata(vertices, [], faces)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new(mesh.name, mesh)
    scene.collection.objects.link(obj)
    obj.location = (center[0], center[1], base)
    mesh.materials.append(finish('Slate', (0.031, 0.040, 0.053), 0.015, 0.88))
    return obj


def compose(scene, path, points, view, pixels):
    direction, lens, aspect = VIEWS[view]
    scene.render.resolution_x = round(pixels * min(1.0, aspect))
    scene.render.resolution_y = round(pixels * min(1.0, 1 / aspect))
    if view == 'helmet':
        cutoff = points[:, 2].max() - np.ptp(points[:, 2]) * 0.30
        points = points[points[:, 2] >= cutoff]
    center = (points.min(axis=0) + points.max(axis=0)) * 0.5
    eye = np.asarray(Vector(direction).normalized())
    right = np.cross([0.0, 0.0, 1.0], eye)
    right /= np.linalg.norm(right)
    up = np.cross(eye, right)
    relative = points - center
    # Blender's automatic sensor fit uses 36 mm along the longer frame axis.
    extent = np.maximum(
        abs(relative @ right) / min(1.0, aspect), abs(relative @ up) / min(1.0, 1 / aspect)
    )
    distance = np.max(relative @ eye + 1.12 * extent * lens / 18)
    render(scene, path, center, center + distance * eye, lens)


def main(args):
    args.output = args.output.resolve()
    if OUTPUT not in args.output.parents:
        raise ValueError('Choose a preview folder inside test-results')
    for name in ['preview.json', *(f'{view}.png' for view in args.views)]:
        target = args.output / name
        if target.is_symlink() or (target.exists() and target.samefile(args.source)):
            raise ValueError('A preview path aliases another file')
    report = metadata(args.source)
    scene = studio(args.output, samples=args.samples)
    scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=str(args.source.resolve()))
    widgets = {p.custom_shape for o in scene.objects if o.type == 'ARMATURE' for p in o.pose.bones}
    objects = [
        o for o in scene.objects if o.type == 'MESH' and not o.hide_render and o not in widgets
    ]
    if not objects:
        raise ValueError('No visible imported meshes')
    report['renderer'] = f'Blender {bpy.app.version_string} Cycles {scene.cycles.device}'
    report['textures'] = {i.name: list(i.size) for i in bpy.data.images if i.packed_file}
    report['coordinates'] = (
        'Pose bounds in Blender meters (+Z up), joint centers in glTF meters (+Y up)'
    )
    report['joints'] = {}
    report['samples'] = args.samples
    idle = args.idle or ('Idle' if 'Idle' in report['clips'] else None)
    flight = args.flight or ('Fly' if 'Fly' in report['clips'] else None)
    set_pose(scene, idle, args.phase)
    points, report['triangles'] = geometry(objects)
    height = float(np.ptp(points[:, 2]))
    center = (points.min(axis=0) + points.max(axis=0)) * 0.5
    softboxes(scene, center, height)
    floor = backdrop(scene, center, height, points[:, 2].min() - 0.001)
    for view in args.views:
        if view == 'flight' and not flight:
            continue
        clip = flight if view == 'flight' else idle
        floor.hide_render = view == 'flight'
        floor.rotation_euler.z = pi if view == 'back' else 0.0
        seconds = set_pose(scene, clip, args.phase)
        points, _ = geometry(objects)
        if clip and clip not in report['joints']:
            joints = {}
            for obj in scene.objects:
                if obj.type != 'ARMATURE':
                    continue
                for bone in obj.pose.bones:
                    x, y, z = obj.matrix_world @ bone.head
                    joints[bone.name] = [x, z, -y]
            report['joints'][clip] = joints
        report['poses'][view] = {
            'clip': clip,
            'seconds': seconds,
            'min': points.min(axis=0).tolist(),
            'max': points.max(axis=0).tolist(),
        }
        compose(scene, args.output / (view + '.png'), points, view, args.pixels)
    (args.output / 'preview.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, nargs='?', default=LOCAL)
    parser.add_argument('--output', type=Path, default=OUTPUT / 'local-preview')
    parser.add_argument('--samples', type=int, default=24)
    parser.add_argument('--pixels', type=int, default=1440, help='longer image dimension')
    parser.add_argument('--views', nargs='+', choices=VIEWS, default=list(VIEWS))
    parser.add_argument('--idle')
    parser.add_argument('--flight')
    parser.add_argument('--phase', type=float, default=1 / 3, help='fraction along each clip')
    options = parser.parse_args(sys.argv[sys.argv.index('--') + 1 :])
    if not 0 <= options.phase <= 1 or options.samples < 1 or options.pixels < 16:
        parser.error('Use phase 0–1, at least one sample and at least 16 pixels')
    main(options)

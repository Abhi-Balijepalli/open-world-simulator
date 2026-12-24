"""Build the editable Kestrel hero model, procedural flight study and portable GLB."""

from math import radians
from pathlib import Path
import sys

import bpy
from mathutils import Euler

sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio import export, product_lights, render, studio


def attach_pair(directory):
    objects = bpy.data.objects
    before = set(objects)
    bpy.ops.import_scene.gltf(filepath=str(directory / 'nozzle.glb'))
    for part in set(objects) - before:
        if part.type != 'MESH':
            continue
        # Link both geometry and the iris action. Each copy has its own gimbal.
        other = part.copy()
        bpy.context.scene.collection.objects.link(other)
        for side, obj in [('L', part), ('R', other)]:
            obj.name = part.data.name + side
            obj.parent = objects['Gimbal' + side]
            obj.location.z -= .055
            keys = obj.data.shape_keys
            if keys and side == 'L':
                keys.animation_data_clear()
                for frame, opening in [(1,0), (24,.25), (48,1.), (72,0)]:
                    keys.key_blocks[1].value = opening
                    keys.key_blocks[1].keyframe_insert('value', frame=frame)


def pose(scene):
    # glTF +Y-up becomes Blender +Z-up. The shoulders swing about X, forward
    # is +Y, and Z-axis heading belongs to the root, not to individual limbs.
    def rotate(name, frame, x=0, y=0, z=0):
        obj = bpy.data.objects[name]
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = Euler((x,y,z)).to_quaternion()
        obj.keyframe_insert('rotation_quaternion', frame=frame)

    scene.frame_end = 72
    for frame, lift, pitch, unlock in [
        (1,0.,0.,0.), (8,0.,0.,1.18), (16,0.,0.,0.),
        (24,1.,0.,0.), (48,1.,1.17,0.), (64,1.,0.,0.), (72,0.,0.,0.),
    ]:
        rotate('Kestrel', frame, -pitch)
        rotate('Crown', frame, pitch * .71)
        rotate('Canopy', frame, unlock)
        for sign, side in [(-1,'L'), (1,'R')]:
            wing = sign * (.415 + pitch*.3)
            rotate('Wing'+side, frame, .035+pitch*.22, wing)
            rotate('Gimbal'+side, frame, -.13-pitch*.16, -wing+sign*.12)
            rotate('Shoulder'+side, frame, -.16, -sign*(.16+.21*lift))
            rotate('Forearm'+side, frame, .28)
            rotate('Palm'+side, frame, -.37*lift)
            rotate('Hip'+side, frame, .08+lift*(.067+sign*.095), -sign*.072)
            rotate('Knee'+side, frame, -.16-lift*(.15+sign*.085))
            rotate('Ankle'+side, frame, .08+pitch*.24)
            for i in range(1,5):
                rotate('Digit'+str(i)+side, frame, .5-.29*lift+pitch*.31)
                rotate('Tip'+str(i)+side, frame, .74-.22*lift)
    scene.frame_set(1)


def hero_modifiers():
    # Editable authoring stack. Closing coincident seams first avoids bevels
    # across the diagonal of each tessellated panel. Browser mesh stays light.
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH' or not obj.name.endswith('_Plates'):
            continue
        seam = obj.modifiers.new('Join panel seams', 'WELD')
        seam.merge_threshold = .000002
        fillet = obj.modifiers.new('Machined edges', 'BEVEL')
        fillet.width = .00055
        fillet.segments = 4
        fillet.limit_method = 'ANGLE'
        fillet.angle_limit = radians(34)
        fillet.use_clamp_overlap = True
        fillet.harden_normals = True
        fillet.loop_slide = False


if __name__ == '__main__':
    directory = Path(sys.argv[sys.argv.index('--')+1]).resolve()
    scene = studio(directory, samples=18)
    bpy.ops.import_scene.gltf(filepath=str(directory / 'kestrel-input.glb'))
    attach_pair(directory)
    pose(scene)
    # Capture the browser mesh before applying the optional hero bevels.
    export(directory / 'kestrel.glb')
    hero_modifiers()
    scene.frame_set(24)
    product_lights(scene, (0,0,0), 1.3)
    graph = bpy.context.evaluated_depsgraph_get()
    print('Authoring triangles', sum(
        sum(len(p.vertices)-2 for p in obj.evaluated_get(graph).data.polygons)
        for obj in scene.objects if obj.type == 'MESH'
    ))
    scene.render.resolution_x = 1100
    scene.render.resolution_y = 1500
    render(scene, directory/'kestrel.png', (0,0,-.041), (1.76,3.76,.42))
    scene.render.resolution_y = 1100
    render(scene, directory/'helmet.png', (0,0,.64), (.76,1.3,.83), 78)
    render(scene, directory/'propulsion.png', (0,0,.39), (-.89,-1.38,.575))
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(directory/'Kestrel.blend'))

"""Shared headless Blender studio and glTF export helpers for Emerald City."""

import bpy
from mathutils import Vector


def studio(directory, samples=12):
    """Create a clean local scene, preferring native GPU Cycles kernels."""
    directory.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.max_bounces = 5
    scene.cycles.use_denoising = True
    scene.render.film_transparent = False
    scene.render.resolution_percentage = 100
    scene.render.resolution_x, scene.render.resolution_y = 1024, 1024
    scene.render.image_settings.file_format = 'PNG'
    scene.render.fps = 24
    scene.frame_start, scene.frame_end = 1, 25
    scene.unit_settings.system = 'METRIC'
    scene.world = bpy.data.worlds.new('Studio dome')
    scene.world.use_nodes = True
    tree = scene.world.node_tree
    sky = tree.nodes.get('Background')
    coordinates = tree.nodes.new('ShaderNodeTexCoord')
    split = tree.nodes.new('ShaderNodeSeparateXYZ')
    scale = tree.nodes.new('ShaderNodeMapRange')
    scale.inputs['From Min'].default_value = -.22
    scale.inputs['From Max'].default_value = .52
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (.078, .106, .142, 1.)
    ramp.color_ramp.elements[1].color = (.009, .017, .027, 1.)
    tree.links.new(coordinates.outputs['Generated'], split.inputs[0])
    tree.links.new(split.outputs['Z'], scale.inputs[0])
    tree.links.new(scale.outputs[0], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], sky.inputs['Color'])
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for backend in ('METAL', 'OPTIX', 'HIP', 'CUDA', 'ONEAPI'):
        try:
            prefs.compute_device_type = backend
        except TypeError:
            continue
        prefs.refresh_devices()
        if not any(d.type == backend for d in prefs.devices):
            continue
        for d in prefs.devices:
            d.use = d.type == backend
        scene.cycles.device = 'GPU'
        print('Cycles', backend, [d.name for d in prefs.devices if d.use])
        break
    else:
        scene.cycles.device = 'CPU'
        print('Cycles CPU')
    return scene


def finish(name, color, metal, rough, glow=0., coat=0.):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    inputs = mat.node_tree.nodes.get('Principled BSDF').inputs
    inputs['Base Color'].default_value = (*color, 1)
    inputs['Metallic'].default_value = metal
    inputs['Roughness'].default_value = rough
    inputs['Coat Weight'].default_value = coat
    inputs['Coat Roughness'].default_value = .18
    if glow:
        inputs['Emission Color'].default_value = (*color, 1)
        inputs['Emission Strength'].default_value = glow
    return mat


def brushed_metal(directory):
    """Bake a procedural anisotropic grain to a tiny tile in UV space."""
    mat = finish('Brushed titanium', (.45, .49, .54), .87, .29)
    tree = mat.node_tree
    link = tree.links.new
    src = tree.nodes.new('ShaderNodeTexCoord')
    stretch = tree.nodes.new('ShaderNodeVectorMath')
    stretch.operation = 'MULTIPLY'
    stretch.inputs[1].default_value = (3, 125, 1)
    noise = tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1
    noise.inputs['Detail'].default_value = 3
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (.23, .25, .28, 1)
    ramp.color_ramp.elements[1].color = (.76, .81, .87, 1)
    emit = tree.nodes.new('ShaderNodeEmission')
    output = tree.nodes.get('Material Output').inputs['Surface']
    link(src.outputs['UV'], stretch.inputs[0])
    link(stretch.outputs[0], noise.inputs['Vector'])
    link(noise.outputs['Fac'], ramp.inputs[0])
    link(ramp.outputs[0], emit.inputs['Color'])
    link(emit.outputs[0], output)
    img = bpy.data.images.new('Titanium grain', 128, 128, alpha=False)
    img.filepath_raw = str(directory / 'titanium.png')
    img.file_format = 'PNG'
    bake = tree.nodes.new('ShaderNodeTexImage')
    bake.image = img
    tree.nodes.active = bake
    bpy.ops.mesh.primitive_plane_add()
    target = bpy.context.object
    target.data.materials.append(mat)
    bpy.ops.object.bake(type='EMIT', margin=2)
    img.save()
    img.pack()
    bpy.data.objects.remove(target, do_unlink=True)
    shader = tree.nodes.get('Principled BSDF')
    link(shader.outputs[0], output)
    link(bake.outputs[0], shader.inputs['Base Color'])
    # Keep the disconnected source nodes editable in the local .blend.
    for i, node in enumerate([src, stretch, noise, ramp, emit]):
        node.location = (-1300 + 265*i, -780)
    bake.location = (-620, 170)
    return mat


def product_lights(scene, aim, size):
    """Three softboxes plus a warm strip light, scaled to the subject."""
    for name, pos, energy, rgb, width, height in (
        ('Key', (-2, -1.5, 2.4), 150, (1., .94, .85), 1.25, 3.5),
        ('Rim', (1., 1., 1.45), 210, (.42, .73, 1.), .65, 2.7),
        ('Fill', (1.5, -2.4, -.65), 90, (.67, .84, 1.), 1., 3.),
        ('Strip', (-.8, .85, -.25), 65, (1., .54, .31), .25, 1.8),
    ):
        light = bpy.data.lights.new(name, 'AREA')
        light.shape = 'RECTANGLE'
        light.size, light.size_y = width * size, height * size
        light.energy = energy * size**2
        light.color = rgb
        obj = bpy.data.objects.new(name, light)
        scene.collection.objects.link(obj)
        obj.location = Vector(aim) + Vector(pos) * size
        obj.rotation_euler = (Vector(aim) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def render(scene, path, aim, position, lens=65):
    if scene.camera is None:
        cam = bpy.data.cameras.new('Product')
        scene.camera = bpy.data.objects.new('Product', cam)
        scene.collection.objects.link(scene.camera)
    obj = scene.camera
    obj.data.lens = lens
    obj.data.clip_start = .001
    obj.location = position
    obj.rotation_euler = (Vector(aim) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def export(path, animated=True):
    """Export in meters with +Y up. Lights and cameras remain in the .blend only."""
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', export_yup=True, export_apply=False,
        export_animations=animated, export_animation_mode='SCENE', export_frame_range=True,
        export_anim_scene_split_object=False,
        export_morph=True, export_texcoords=True, export_normals=True, export_use_gltfpack=False,
        export_cameras=False, export_lights=False, export_materials='EXPORT',
        export_copyright='Emerald City contributors, Apache-2.0',
    )

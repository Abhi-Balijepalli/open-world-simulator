"""Bake original retail interiors for the Seattle shopfront atlas.

    blender -b --factory-startup -P tools/blender/storefronts.py -- /tmp/shops
    ffmpeg -i /tmp/shops/%d.png -vf 'scale=256:320:flags=lanczos,tile=8x1' \
        -frames:v 1 -c:v libwebp -quality 93 assets/architecture/shop_interiors.webp

The eight rooms are lit and rendered offline. Only their radiance is shipped.
The shopfront bars, glazing, reflections and awnings are separate in the game.
"""
import math
from pathlib import Path
from random import Random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
from studio import finish, studio


def room(scene, style):
    rng = Random(23811 + 73 * style)
    mesh = bmesh.new()
    materials = []

    def surface(name, color, metal=0., rough=.53, glow=0.):
        materials.append(finish(name, color, metal, rough, glow))
        return len(materials) - 1

    iron = surface('Black oxide', (.021, .022, .021), .52, .28)
    walnut = surface('Walnut', (.16, .057, .026))
    oak = surface('White oak', (.44, .238, .134))
    brass = surface('Brass', (.64, .381, .141), .74, .24)
    paper = surface('Porcelain', (.84, .81, .74), 0, .28)
    wall = surface('Plaster', (.58, .54, .46))
    green = surface('Spruce enamel', (.046, .118, .102), .23, .26)
    concrete = surface('Ground concrete', (.24, .218, .20), .09, .27)
    clay = surface('Terracotta', (.42, .102, .046))
    glass = surface('Bottle', (.022, .044, .015), .30, .12)
    leaves = [surface('Foliage', (.033, .115, .048)),
              surface('New leaves', (.086, .193, .045))]
    led = surface('Opal diffuser', (1., .68, .37), 0, .36, 9)
    palette = [walnut, green, iron, paper, clay, brass, oak, concrete]
    covers = palette + [surface('Dust jacket', (rng.random()*.45, rng.random()*.36,
                                                rng.random()*.28)) for _ in range(14)]

    # Build the entire room in one bmesh without thousands of bpy objects.
    def part(material, primitive, origin, dimensions, rotation=None, **args):
        transform = Matrix.Translation(origin)
        if rotation is not None:
            transform @= rotation.to_matrix().to_4x4()
        transform @= Matrix.Diagonal((*dimensions, 1))
        verts = primitive(mesh, matrix=transform, **args)['verts']
        for v in verts:
            for face in v.link_faces:
                face.material_index = material

    def box(m, x, y, z, w, d, h):
        part(m, bmesh.ops.create_cube, (x, y, z), (w, d, h), size=1.)

    def turn(m, x, y, z, r, h, top=None):
        part(m, bmesh.ops.create_cone, (x, y, z), (1., 1., h), cap_ends=True,
             radius1=r, radius2=r if top is None else top, depth=1., segments=20)

    def rod(m, start, end, radius):
        a, b = Vector(start), Vector(end)
        v = b - a
        part(m, bmesh.ops.create_cone, (a+b)/2, (1, 1, v.length), v.to_track_quat('Z', 'Y'),
             cap_ends=True, radius1=radius, radius2=radius, depth=1., segments=8)

    def light(x, y, z, watts, side, tint=(1., .70, .45), aim=None):
        emitter = bpy.data.lights.new('Soft light', 'AREA')
        emitter.energy, emitter.color, emitter.size = watts, tint, side
        source = bpy.data.objects.new('Luminaire', emitter)
        scene.collection.objects.link(source)
        source.location = x, y, z
        if aim:
            source.rotation_euler = (Vector(aim)-source.location).to_track_quat('-Z', 'Y').to_euler()

    def pendant(x, y, h, m=iron):
        turn(iron, x, y, (h+3.05)/2, .008, 3.05-h)
        turn(brass, x, y, h+.177, .048, .16)
        turn(m, x, y, h+.07, .195, .14, .055)
        turn(led, x, y, h-.008, .177, .016)
        light(x, y, h-.03, 28, .32)

    def plant(x, y, z, size, ceramic):
        turn(ceramic, x, y, z+.14*size, .155*size, .28*size, .225*size)
        turn(iron, x, y, z+.284*size, .21*size, .008*size)
        root = Vector((x, y, z+.28*size))
        for i in range(25):
            a = i * 2.4
            distance = rng.uniform(.12, .33)*size
            tip = root + Vector((math.cos(a)*distance, math.sin(a)*distance,
                                  (.33 + .5*i/25) * size))
            axis = Vector((math.cos(a), math.sin(a), rng.uniform(-.45, 1.9))).normalized()
            rod(leaves[0], root, tip, .005*size)
            part(rng.choice(leaves), bmesh.ops.create_icosphere, tip+axis*.085*size,
                 (.068*size, .023*size, .154*size), axis.to_track_quat('Z', 'Y'),
                 radius=1, subdivisions=2)

    def shelf(x, y, z, width, bottles):
        box(oak, x, y, z, width, .39, .037)
        box(led, x, y-.136, z-.022, width-.07, .015, .012)
        u = x - width/2 + .04
        while u < x + width/2 - .1:
            if bottles:
                h = rng.uniform(.135, .21)
                turn(glass, u, y-.04, z+.02+h/2, .044, h)
                turn(glass, u, y-.04, z+.051+h, .044, .06, .016)
                turn(glass, u, y-.04, z+.11+h, .016, .063)
                turn(brass, u, y-.04, z+.143+h, .017, .03)
                turn(rng.choice([paper, walnut, clay]), u, y-.04, z+.098, .045, .075)
                u += .112
            else:
                w, h = rng.uniform(.025, .074), rng.uniform(.18, .313)
                v = y - rng.uniform(0, .05)
                box(rng.choice(covers), u+w/2, v, z+.019+h/2, w, .217, h)
                for dy in [.055, h*.85]:
                    box(rng.choice(palette), u+w/2, v-.11, z+dy, .85*w, .005, .012)
                u += w+.003

    def table(x, y):
        turn(iron, x, y, .026, .255, .052)
        turn(iron, x, y, .388, .042, .72)
        turn(oak, x, y, .755, .39, .05)
        for side in [-1, 1]:
            u = x + side*.53
            turn(walnut, u, y, .436, .214, .044)
            for a in [-1, 1]:
                for b in [-1, 1]:
                    rod(iron, (u+.18*a, y+.18*b, 0), (u+.123*a, y+.123*b, .422), .014)
                rod(walnut, (u+.13*side, y+.145*a, .43), (u+.186*side, y+.145*a, .83), .02)
            box(walnut, u+.18*side, y, .819, .045, .385, .103)
            turn(paper, x+side*.213, y, .79, .096, .016)
            turn(paper, x+side*.213, y, .84, .044, .095, .056)
            turn(walnut, x+side*.213, y, .888, .05, .004)
        plant(x, y, .78, .205, green)

    def cabinet(y, w, m):
        box(m, 0, y, .496, w, .65, .97)
        box(iron, 0, y, .042, w+.02, .665, .084)
        for n in range(1, int(w/.047)):
            box(m, n*.047-w*.5, y-.34, .524, .027, .047, .879)
        box(paper, 0, y, 1., w+.11, .79, .069)
        box(led, 0, y-.361, .953, w-.047, .02, .016)

    def art(x, w):
        box(iron, x, 4.378, 1.75, w+.04, .065, 1.57)
        box(paper, x, 4.337, 1.75, w, .025, 1.53)
        for i in range(7):
            box(rng.choice(palette), x+rng.uniform(-.24, .24)*w, 4.32-.005*i,
                rng.uniform(1.37, 2.13), rng.uniform(.12, .31)*w, .006, rng.uniform(.2, .56))

    def bicycle(x, y, z, enamel):
        for offset in [-.53, .53]:
            centre = Vector((x+offset, y, z))
            def rim(theta):
                return centre + .34*Vector((math.cos(theta), 0, math.sin(theta)))
            for i in range(36):
                a = rim(math.tau*i/36)
                rod(iron, a, rim(math.tau*(i+1)/36), .025)
                rod(brass, centre, a, .004)
        crank = (x-.11, y, z-.042)
        rear = (x-.53, y, z)
        seat = (x-.26, y, z+.54)
        head = (x+.311, y, z+.48)
        for a, b in [(crank, rear), (rear, seat), (seat, head), (crank, head),
                     (seat, crank), ((x+.53, y, z), head)]:
            rod(enamel, a, b, .023)
        rod(iron, seat, (x-.286, y, z+.659), .021)
        box(iron, x-.286, y, z+.659, .22, .11, .056)
        rod(brass, head, (x+.356, y, z+.63), .026)
        rod(iron, (x+.356, y-.24, z+.63), (x+.356, y+.24, z+.63), .018)
        rod(iron, crank, (x+.05, y, z-.179), .018)

    box(concrete, 0, 2.1, -.056, 5.8, 5.4, .11)
    for n in range(-5, 6):
        box(iron, n*.62, 2.1, -.001, .005, 5.4, .003)
        box(iron, 0, n*.62+2.1, -.001, 5.8, .005, .003)
    box(wall if style not in (3, 6) else green, 0, 4.5, 1.5, 5.8, .16, 3.1)
    for x in [-2.763, 2.763]:
        box(wall, x, 2.1, 1.5, .15, 5.3, 3.1)
    box(iron if style in (0, 3, 6) else wall, 0, 2.1, 3.114, 5.8, 5.4, .128)
    for y in [.71, 2.21, 3.82]:
        box(iron, 0, y, 3.013, 5.5, .067, .074)
        for x in [-1.65, -.55, .55, 1.65]:
            turn(iron, x, y, 2.91, .071, .162)
            turn(led, x, y, 2.823, .059, .018)
    light(0, -.67, 1.95, 38, 2.3, (.54, .68, 1.), (0, 2, .55))
    light(0, 2.2, 2.914, 84, 2.85)
    for x in [-1.18, 1.18]:
        light(x, 3.69, 2.79, 39, .63, (1., .76, .48), (x, 4.5, 1.37))

    if style == 6:  # cycle repair
        for i in range(13):
            box(concrete, 0, 4.389, .125+i*.23, 5.46, .06, .217)
        bicycle(.09, 4., 1.69, clay)
        box(oak, 0, 3.98, 1.29, 2.36, .78, .068)
        box(led, 0, 3.67, 1.25, 2.27, .087, .014)
        box(walnut, -.146, 1.11, .125, 2.2, .666, .25)
        bicycle(-.146, 1.11, .613, brass)
        for x in [-1.89, 1.89]:
            shelf(x, 4.16, 1.83, 1.17, False)
            pendant(x, 3.27, 2.25)
    elif style in (1, 3):  # bookseller / back bar
        for x in [-1.8, -.6, .6, 1.8]:
            for j in range(6):
                shelf(x, 4.17, .32+.389*j, 1.16, style == 3)
            box(walnut, x-.6, 4.17, 1.41, .04, .41, 2.8)
        if style == 3:
            cabinet(2., 4.7, walnut)
            for x in [-1.2, -.4, .4, 1.2]:
                turn(iron, x, 1.19, .038, .25, .05)
                turn(brass, x, 1.19, .36, .029, .692)
                turn(iron, x, 1.19, .714, .2, .104)
                pendant(x, 1.99, 2.12, brass)
        else:
            for x in [-.89, .83]:
                box(walnut, x, 1.37, .386, 1.37, .74, .77)
                for u in [-.39, 0, .39]:
                    for i in range(rng.randint(3, 8)):
                        box(rng.choice(covers), x+u, 1.3, .8+.046*i, .26, .36, .046)
                pendant(x, 1.37, 2.01, green)
    else:
        if style == 0:  # espresso bar
            cabinet(3., 4.27, green)
            for x in [-1.36, 1.36]:
                shelf(x, 4.17, 1.53, 1.25, True)
                pendant(x, 2.86, 2.10)
            box(iron, 0, 4.33, 1.89, 1.33, .1, .91)
            for i in range(8):
                for x in [-.579, .067]:
                    box(paper, x+.19, 4.27, 2.191-i*.085, rng.uniform(.31, .43), .01, .013)
                    box(paper, x+.47, 4.27, 2.191-i*.085, .081, .01, .013)
            box(iron, -.56, 3., 1.27, .865, .471, .474)
            for i in range(8):
                turn(paper, -.91+i*.1, 2.93, 1.55, .048, .088)
            table(.11, .84)
        elif style == 4:  # nursery
            for y, height, count in [(3.78, 1.03, 7), (2.37, .64, 5), (1., .229, 4)]:
                box(oak, 0, y, height*.5, 4.79, .68, height)
                for n in range(count):
                    plant((n-(count-1)*.5)*.846, y, height, rng.uniform(.54, 1.47),
                          rng.choice([clay, green, paper]))
            pendant(0, 1.96, 2.19, green)
        else:
            art(-.76, 1.25)
            art(.76, 1.25)
            for n in range(12):
                for sign in [-1, 1]:
                    box(oak, (1.56+n*.086)*sign, 4.309, 1.5, .049, .146, 3.)
            if style == 2:
                box(green, 0, 3.65, .28, 4.2, .69, .48)
                box(green, 0, 3.951, .753, 4.2, .16, .49)
                for x in [-.85, .85]:
                    table(x, 2.62)
                    pendant(x, 2.58, 1.98, brass)
                plant(-.66, 1.1, 0, 1.24, clay)
            elif style == 5:
                for x in [-.719, .719]:
                    box(clay, x, 2.12, .3, 1.4, .88, .39)
                    box(clay, x, 2.47, .648, 1.4, .225, .39)
                plant(1.12, 1.702, 0, 1.87, paper)
                plant(-1.44, 2.28, 0, 1.48, paper)
            else:
                cabinet(2.72, 2.63, oak)
                plant(-1.58, 2.54, 0, 1.68, iron)
                plant(.976, 2.72, 1.04, .42, paper)
                pendant(.776, 2.12, 2.15, paper)

    data = bpy.data.meshes.new('Display')
    for material in materials:
        data.materials.append(material)
    mesh.to_mesh(data)
    mesh.free()
    scene.collection.objects.link(bpy.data.objects.new('Retail interior', data))
    lens = bpy.data.cameras.new('Store window')
    lens.sensor_fit = 'VERTICAL'
    lens.sensor_height, lens.lens = 24, 25
    camera = bpy.data.objects.new('Store window', lens)
    scene.collection.objects.link(camera)
    camera.location = (rng.uniform(-.28, .28), -2.69, 1.397)
    camera.rotation_euler.x = math.pi/2
    scene.camera = camera


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:]
    dest = Path(args[0]).resolve()
    for i in (map(int, args[1:]) if len(args) > 1 else range(8)):
        scene = studio(dest, samples=16)
        scene.render.resolution_x, scene.render.resolution_y = 384, 480
        scene.view_settings.look = 'AgX - Medium High Contrast'
        scene.view_settings.exposure = .34
        room(scene, i)
        scene.render.filepath = str(dest / f'{i}.png')
        bpy.ops.render.render(write_still=True)

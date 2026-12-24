"""Generate the variable-area engine used on the two flight stabilizers."""

from math import cos, sin, pi, tau, hypot
from pathlib import Path
import sys

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio import brushed_metal, export, finish, product_lights, render, studio


class Revolve:
    """Combine turned surfaces and milled sectors in one indexed mesh.

    Profiles (radius, z) are in mm and trace the outer wall from outlet to inlet.
    Partial arcs have end caps. The angular seam is split in the UV layer only.
    """

    def __init__(self):
        self.vertices = []
        self.faces = []
        self.uv = []
        self.style = []

    def turn(self, material, profile, n=64, mid=0., arc=tau):
        full = arc >= tau
        start = len(self.vertices)
        stride = len(profile)
        for i in range(n if full else n+1):
            angle = mid + (i/n - .5) * arc
            for r, z in profile:
                self.vertices.append((cos(angle)*r*.001, sin(angle)*r*.001, z*.001))
        for i in range(n):
            a = start + i * stride
            b = a + stride if i+1 < n or not full else start
            for j, (_, z) in enumerate(profile):
                k = (j+1) % stride
                v, w = .5 + z / 75, .5 + profile[k][1]/75
                self.faces.append([a+j, b+j, b+k, a+k])
                self.uv.extend([(i/n, v), ((i+1)/n, v), ((i+1)/n, w), (i/n, w)])
                self.style.append(material)
        if not full:
            for end in [0, n]:
                indices = list(range(stride))
                if end:
                    indices.reverse()
                self.faces.append([start+end*stride+i for i in indices])
                self.uv.extend((profile[i][0] / 38, .5+profile[i][1]/75) for i in indices)
                self.style.append(material)

    def build(self, name):
        geom = bpy.data.meshes.new(name)
        geom.from_pydata(self.vertices, [], self.faces)
        mesh = bpy.data.objects.new(name, geom)
        bpy.context.scene.collection.objects.link(mesh)
        for m in dict.fromkeys(self.style):
            geom.materials.append(m)
        uv = geom.uv_layers.new()
        uv.data.foreach_set('uv', [v for pair in self.uv for v in pair])
        for p, mat in zip(geom.polygons, self.style):
            p.material_index = geom.materials.find(mat.name)
        geom.update()
        return mesh


def build(directory):
    titanium = brushed_metal(directory)
    ceramic = finish('Shield ceramic', (.048, .055, .07), .58, .38)
    copper = finish('Copper jacket', (.53, .235, .078), .81, .255)
    arc = finish('Ion emitter', (.084, .63, 1.), .25, .16, 4.8)
    steel = finish('Heated nickel', (.18, .217, .25), .88, .27)

    shell = Revolve()
    # Threaded neck and the ceramic lining of the combustion chamber.
    shell.turn(ceramic, [(26,-22),(31,-8),(34,9),(33,27),(26,37.5),(.1,37.5),(.1,16),(21,15),(23,-22)])
    shell.turn(titanium, [(30,24),(34.5,26),(34.5,28),(31,29),(27,35),(23,35),(24,24)])
    shell.turn(copper, [(31,19),(35,20),(35,22),(32,23)])
    shell.turn(titanium, [(31,5),(36,6),(37.5,8),(37.5,10),(35,11),(33,18.5),(29,17)])
    shell.turn(ceramic, [(34,10),(36,11),(36,13),(33,14)])
    shell.turn(arc, [(31,2),(35,2),(35,4),(31,5)])
    shell.turn(copper, [(32,-5),(35,-4),(35,-1),(32,0)])
    shell.turn(steel, [(25,-14),(34,-10),(36,-8),(36,-6),(32,-5),(27,-5)])
    shell.turn(arc, [(18,-14),(20,-11),(20,2),(11,2),(9,-12),(12,-14)])
    shell.turn(titanium, [(11,-16),(13,-15),(11,-8),(7,-9),(6,-16)])
    shell.turn(arc, [(5,-18),(7,-17),(7,-15),(.02,-15),(.02,-18)])
    for i in range(24):
        a = i*tau/24
        shell.turn(titanium, [(30,-5),(34,-4),(36,-.5),(36,6),(32,7)], 3, a, .09)
        shell.turn(copper, [(20,-16),(22,-15),(24,-7),(21,-8)], 2, a, .13)
        shell.turn(steel, [(28,28),(32,28),(29,34),(26,34)], 2, a, .12)
    shell.build('Nozzle')

    # Shingled heat shields pivot at the clamp band. One shape key for all
    # twelve vanes keeps the gimbal independent of the pilot skeleton.
    petals = Revolve()
    for i in range(12):
        a = i*tau/12
        petals.turn(steel, [(24,-37.5),(26,-36.8),(34,-11),(33,-8),(29,-9),(21.7,-36.2)], 5, a, .496)
        petals.turn(titanium, [(27,-36),(35.2,-11),(34,-10),(25.8,-35)], 4, a, .27)
        petals.turn(copper, [(25,-36),(28.3,-32),(28.1,-31),(25.8,-32)], 4, a, .268)
    iris = petals.build('Iris')
    iris.shape_key_add(name='Basis')
    opened = iris.shape_key_add(name='Open')
    for pt in opened.data:
        x, y, z = pt.co
        r = hypot(x,y)
        dr, dz = r-.031, z+.009
        angle = .29
        new = .031 + dr*cos(angle)-dz*sin(angle)
        pt.co = (x*new/r, y*new/r, -.009 + dr*sin(angle)+dz*cos(angle))
    for frame, value in [(1,0.), (25,1.)]:
        opened.value = value
        opened.keyframe_insert('value', frame=frame)


if __name__ == '__main__':
    directory = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
    scene = studio(directory)
    build(directory)
    scene.frame_set(1)
    export(directory / 'nozzle.glb')
    product_lights(scene, (0,0,0), .095)
    scene.frame_set(15)
    render(scene, directory / 'nozzle.png', (0,0,0), (.12,-.163,-.114))
    bpy.ops.wm.save_as_mainfile(filepath=str(directory / 'nozzle.blend'))

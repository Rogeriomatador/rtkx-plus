import unittest
from types import SimpleNamespace as NS
from scene_report import scene_report


def obj(name, kind='MESH', parent=None):
    return NS(name=name, type=kind, parent=parent, modifiers=[], material_slots=[],
              data=NS(vertices=[1, 2, 3], polygons=[1]) if kind == 'MESH' else None)


class SceneReportTests(unittest.TestCase):
    def test_counts_selection_and_limit(self):
        a, b, c = obj('A'), obj('B', 'CAMERA'), obj('C')
        scene = NS(name='Cena', frame_current=8, unit_settings=NS(system='METRIC', scale_length=1), objects=[a, b, c])
        report = scene_report(scene, ['C'], 2)
        self.assertEqual(report['types'], {'CAMERA': 1, 'MESH': 2})
        self.assertEqual(report['objects_total'], 3)
        self.assertEqual(report['objects_omitted'], 1)
        self.assertEqual(report['objects_shown'][0]['name'], 'C')
        self.assertEqual(report['objects_shown'][0]['mesh']['faces'], 1)

    def test_materials_parent_and_modifiers(self):
        parent = obj('Parent')
        child = obj('Child', parent=parent)
        child.modifiers = [NS(type='SUBSURF')]
        child.material_slots = [NS(material=NS(name='Metal')), NS(material=None)]
        scene = NS(name='Cena', frame_current=1, unit_settings=NS(system='NONE', scale_length=1), objects=[child])
        item = scene_report(scene)['objects_shown'][0]
        self.assertEqual((item['parent'], item['modifiers'], item['materials']), ('Parent', ['SUBSURF'], ['Metal']))


if __name__ == '__main__':
    unittest.main()

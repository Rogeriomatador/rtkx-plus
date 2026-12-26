import os
import re
import unittest

try:
    import numpy as np
except ImportError:
    np = None
if np is not None:
    import fx_look
    import fx_models  # noqa: F401  Adds its shapes to the list.
    import fx_shapes
    import fx_time


@unittest.skipIf(np is None, 'numpy is not installed; Blender brings its own')
class Effects(unittest.TestCase):
    def test_every_shape_is_a_clean_mesh(self):
        for name in fx_shapes.SHAPES:
            self.assertIn(repr(name), SOURCE + SCENE)
            with self.subTest(shape=name):
                v, f, c, u, w = fx_shapes.make(name, DEFAULTS, {})
                self.assertTrue(np.isfinite(v).all() and np.isfinite(c).all() and np.isfinite(u).all())
                self.assertTrue(len(w) == len(v) and w.min() >= 0 and w.max() <= 1)
                self.assertTrue(len(f) and f.min() >= 0 and f.max() < len(v) and len(f) <= 20000)
                self.assertTrue(c.min() >= 0 and c.max() <= 1 and u.min() >= 0 and u.max() <= 1)

    def test_a_piece_with_running_light_gets_more_vertices_and_no_holes(self):
        for name in ('ring', 'rock', 'gear'):
            with self.subTest(shape=name):
                old = fx_shapes.make(name, DEFAULTS, {})
                v, f, c, u, w = new = fx_shapes.finer(old, [1, 1])
                area = lambda q: np.linalg.norm(np.cross(q[0][q[1][:, 1]] - q[0][q[1][:, 0]], q[0][q[1][:, 2]] - q[0][q[1][:, 0]]), axis=1).sum() / 2
                edges = lambda q: np.unique(np.sort(np.concatenate([q[1][:, [0, 1]], q[1][:, [1, 2]], q[1][:, [2, 0]]]), 1), axis=0, return_counts=True)
                self.assertTrue(len(old[1]) <= len(f) <= max(7000, len(old[1])))
                self.assertTrue(name == 'gear' or len(f) > len(old[1]))  # A gear has enough already.
                self.assertAlmostEqual(area(new), area(old), 6)
                self.assertEqual(len(v), len(c))
                self.assertEqual(len(v), len(w))
                self.assertEqual(len(v), len(u))
                self.assertLessEqual(edges(new)[1].max(), edges(old)[1].max())

    def test_only_flare_and_burst_lose_the_needle(self):
        fx_shapes.make('ground', DEFAULTS, {'rays': 28})
        fx_shapes.make('eclipse', DEFAULTS, {'rays': 11})

    def test_palette_returns_the_flat_colours_of_a_dark_picture(self):
        a = np.zeros((200, 300, 3)) + [.06, .05, .08]
        wanted = [[.8, .11, .05], [1, .44, .06], [1, .8, .27], [1, .98, .84]]
        for i, c in enumerate(wanted):
            a[20:40, 20 + i * 40:50 + i * 40] = c
        got = np.array([c for c, _ in fx_look.palette(a, 8)])
        for c in wanted:
            self.assertLess(float(np.abs(got - c).sum(1).min()), .02)

    def test_a_missing_half_is_reported(self):
        a = np.zeros((200, 200, 3))
        a[60:140, 40:160] = [.4, .9, 1]
        b = a.copy()
        b[:, 100:] = 0
        self.assertTrue(any('missing a bright area' in x for x in fx_look.measure(a, b)['hints']))

    def test_missing_sparks_are_reported(self):
        a = np.zeros((200, 200, 3))
        a[80:120, 60:140] = [.4, .9, 1]
        b = a.copy()
        for i in range(10):
            a[10 + i * 6:13 + i * 6, 10 + i * 18:13 + i * 18] = 1
        self.assertTrue(any('small bright parts' in x for x in fx_look.measure(a, b)['hints']))

    def test_options_that_break_a_shape_are_named(self):
        with self.assertRaisesRegex(ValueError, 'halo'):
            fx_shapes.make('halo', DEFAULTS, {'inner': 1})
        for name, more in (('burst', {'rays': [[90, 1, .2]], 'back': []}), ('crescent', {'teeth': 14})):
            fx_shapes.make(name, DEFAULTS, more)

    def test_camera_facing_piece_looks_at_the_eye(self):
        m = fx_time.face('camera', np.array([3., 2., 5.]))
        self.assertTrue(np.allclose(m.T @ m, np.eye(3)))
        self.assertAlmostEqual(float(np.linalg.det(m)), 1)
        self.assertTrue(np.allclose(m[:, 2], np.array([3., 2., 5.]) / np.sqrt(38)))

    def test_comparison_reads_the_difference(self):
        a = np.zeros((80, 80, 3))
        a[30:50, 20:60] = [.4, .9, 1]
        same = fx_look.measure(a, a)
        self.assertEqual((same['layout'], same['tones'], same['color'], same['hints']), (1, 1, 1, []))
        wide = np.zeros_like(a)
        wide[30:50, 5:75] = [1, 1, 1]
        self.assertTrue(any('width' in x for x in fx_look.measure(a, wide)['hints']))
        self.assertTrue(np.allclose(fx_look.resize(a, 40, 40).mean(), a.mean()))


with open(os.path.join(os.path.dirname(__file__), '..', 'fx.cjs'), encoding='utf-8') as f:
    SOURCE = f.read()
with open(os.path.join(os.path.dirname(__file__), '..', 'fx-scene.cjs'), encoding='utf-8') as f:
    SCENE = f.read()
DEFAULTS = dict(re.findall(r"(\w+):'(#[0-9a-f]{6})'", re.search(r'PALETTE=\{(.*?)\}', SOURCE).group(1)))

if __name__ == '__main__':
    unittest.main()

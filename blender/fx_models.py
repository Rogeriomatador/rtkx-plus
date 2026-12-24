"""Models."""
import fx_shapes as s


def trail(pal, points=((0., 0., 0., 0., .2, 0.), (1., 0., 0., 1., .2, 0.)), torn=.3, dark=0., seed=1):
    """test"""
    return s.Mesh()


def gear(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def dial(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def lotus(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def wing(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def galaxy(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def hole(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def curtain(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def dome(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def blade(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def hourglass(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def gate(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def planet(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def eclipse(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def star(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def roots(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def ruin(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def lathe(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def plate(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def sweep(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def sky(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


def ground(pal, detail=1., seed=1):
    """stub"""
    return s.SHAPES["disc"](pal)


s.SHAPES.update({f.__name__: f for f in (gear, dial, lotus, wing, galaxy, hole, curtain, dome, blade, hourglass, gate, planet, eclipse, star, roots, ruin, lathe, plate, sweep, sky, ground, trail)})

"""Road junction fillets by rule (why: code/2026-12-17-road-junction-fillets)."""
import numpy as np


def fillet(grid, g, r, only):
    """Round the junctions of the `g` cells in `grid` (a list of row lists, changed in place): a morphological closing
    by a disc of radius `r` cells, painted only over cells whose glyph is in `only`. The inside corner where two legs
    meet gets a curved fillet of about r instead of a sharp notch, and an island tip narrower than 2r between two legs
    is paved back to where the island is at least 2r wide, so it ends in a rounded nose rather than a sliver that frays
    to mud. Returns the number of cells painted."""
    m = np.array([[c == g for c in row] for row in grid])
    ny, nx = m.shape
    offs = [(di, dj) for dj in range(-r, r + 1) for di in range(-r, r + 1) if di * di + dj * dj <= r * r]

    def grow(a):
        out = np.zeros_like(a)
        for di, dj in offs:
            out[max(0, dj):ny + min(0, dj), max(0, di):nx + min(0, di)] |= \
                a[max(0, -dj):ny - max(0, dj), max(0, -di):nx - max(0, di)]
        return out

    n = 0
    for j, i in zip(*np.nonzero(~grow(~grow(m)) & ~m)):
        if grid[j][i] in only:
            grid[j][i] = g
            n += 1
    return n


def pave_slivers(grid, paved, only):
    """Pave every one-cell sliver of lawn left between two paved floors (an `only` cell with a `paved` glyph on both
    sides, east and west or north and south): such a strip, under 2 u at the opening's lattice, reads as a stray band of
    grass in the paving. It takes the glyph of the neighbours that hold it, the earlier in `paved` when they differ
    (list the specific floors, such as an apron, before the road). Returns the number of cells painted."""
    rank = {g: k for k, g in enumerate(paved)}
    ny, nx = len(grid), len(grid[0])
    todo = []
    for j in range(1, ny - 1):
        for i in range(1, nx - 1):
            if grid[j][i] not in only: continue
            pairs = [(grid[j][i - 1], grid[j][i + 1]), (grid[j - 1][i], grid[j + 1][i])]
            held = [g for a, b in pairs if a in rank and b in rank for g in (a, b)]
            if held: todo.append((j, i, min(held, key=rank.get)))
    for j, i, g in todo: grid[j][i] = g
    return len(todo)

"""Every laid paving style sits in the warm stone family: its stones' mean colour leans red over blue by WARM (as a
share of its brightness) and red over green by RED_OVER_GREEN, so no paving reads grey-blue or green-grey under the golden
grade. Left out, as deliberate mixes: the drill yard's setts, warm brown and cool grey (code/2026-12-17-battery-setts),
and the battery's mauve-tan sandstone setts (code/2026-12-18-warm-stone-shade). why: code/2026-12-18-clear-of-the-rail;
the bar raised from 0.2 to 0.3: code/2026-12-18-inlay-bands

  python tools/kit/test_warm_palettes.py
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stone_styles  # noqa: E402

WARM = 0.3        # (mean R - mean B) / mean brightness, at least (0.2 let coast through at 0.29, and its ramps filmed grey-blue: walk-2026-12-18b gap 6)
RED_OVER_GREEN = 6   # mean R - mean G, at least (a stone, not moss)
MIXED = {'setts', 'sandsetts'}


class WarmPalettes(unittest.TestCase):
    def test_styles_are_warm(self):
        bad = []
        for name, st in stone_styles.STYLES.items():
            if name in MIXED: continue
            pal = st['lay']['pal']
            r, g, b = (sum(c[k] for c in pal) / len(pal) for k in range(3))
            if (r - b) / ((r + g + b) / 3) < WARM or r - g < RED_OVER_GREEN: bad.append(f'{name}: mean ({r:.0f}, {g:.0f}, {b:.0f})')
        self.assertEqual(bad, [], 'paving styles off the warm palette')


if __name__ == '__main__':
    unittest.main()

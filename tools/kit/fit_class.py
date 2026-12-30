"""Fits what the wizard's pupils have carried out to their lessons into the kit: python tools/kit/fit_class.py game/content/assets/class

Astra made the models, in metres; the last fight's view reads the same files (client view3d/class-view.ts). Here each is one still piece, on a
sheet of its own, textures/class.png, which only a land with one of them loads. why: docs/decisions/design/2026-12-30-he-fights-by-your-rules.md
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fit_finds as ff  # noqa: E402

BY = '2026-12-30 Astra, fit_class.py'
CLASS = {
    'class-timetable': ('class-timetable', 0, 'm', 1.05, 2, 'solid', "a board with the goblin pupils' lessons on it"),
    'class-desk': ('class-desk', 0, 'm', 1.15, 2, 'solid', "a pupil's desk and bench"),
    'class-books': ('class-books', 0, 'm', 1.15, 1, 'low', 'school books tied with string'),
}

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    ff.tell(ff.main(sys.argv[1], CLASS, 'class', BY, 1), CLASS, 'fit_class.py')

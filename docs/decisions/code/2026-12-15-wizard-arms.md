---
status: accepted
date: 2026-12-15
topic: 3D view
---
# Keep the wizard's attachment points with the rig

The wizard export defines the hand and forearm carriers, their axes, the guard faces and the bow markers. Animation, grip correction, guard placement and drops all use that frame. Rebuilding the rig for every change to a prop would also require the animation sources and Blender.

The client loads a separate bundle of the [approved cores](../../reference/wizard-arms/cores/before-after.jpg) alongside the wizard. It replaces surfaces on the template before cloning, so instances share geometry and textures. The embedded props remain available if the bundle fails to load. The packing step splits the detached bow pieces and the parts that accept infusions. It keeps one colour map per source model.

Each clone owns its transforms and dressed materials. The bow tips travel with their limb pivots. The wand and whip expose their sockets after posing. Rewindable move records keep the seat number so a replay can sample the corrected pose. Ordinary spells still use the palms.

#!/usr/bin/env bash
# Stands in for `blender --background --python <script> -- <args>` where Blender isn't installed (a cloud session): runs
# the script with the bpy wheel (pip's `bpy`, Blender as a Python module) in the venv at $BPY_VENV (default /tmp/bvenv).
# Set up once:  uv venv -p 3.13 /tmp/bvenv && VIRTUAL_ENV=/tmp/bvenv uv pip install "bpy==5.2.*" numpy pillow
# Then:  BLENDER=tools/sprites-3d/bpy-blender.sh bash tools/sprites-3d/export.sh guard
# Exports match the Windows Blender's (guard.json came out identical). Renders that need a GPU context (Workbench,
# --inspect) fail without libEGL; export and Cycles don't need one.
exec "${BPY_VENV:-/tmp/bvenv}/bin/python" -c "
import os, runpy, sys
import bpy
sys.argv = ['blender'] + sys.argv[1:]
script = sys.argv[sys.argv.index('--python') + 1]
sys.path.insert(0, os.path.dirname(script))
runpy.run_path(script, run_name='__main__')" "$@"

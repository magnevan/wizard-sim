# Upstream

Copied unchanged from https://github.com/gokayfem/shader-skills (`skills/shader-art-coding/`), commit `2e3d0b30d9b588d727159cc7e21b4a0dce50bb3e`, on 2026-11-29. MIT, see `LICENSE`. To update, copy that folder over this one again and keep this file.

Reviewed before install: `scripts/glsl_tools.py` only starts `glslangValidator` (if installed) and makes no network calls; the viewer fetches nothing.

## How it fits this game

The skill is written for Shadertoy (`mainImage`, `iTime`, no custom uniforms). The game's shaders aren't: they are Three.js materials (`glslVersion: THREE.GLSL3`) patched through `onBeforeCompile`, for example `game/packages/client/src/world/kit-water.ts` and `kit-fall.ts`. So use the library functions, references and checks, but:

- write the result as chunk injections or a `ShaderMaterial` with our own uniforms, not as `mainImage`;
- the hard rules about `#version` and custom uniforms are Shadertoy-only and don't apply here;
- leave Three's own lighting and colour management in charge; skip the skill's tonemap and sRGB steps unless the shader writes final colour itself.

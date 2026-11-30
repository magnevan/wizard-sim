// Turns the bundled GLSL (shader-art-coding's glsl_tools.py bundle) into tools/infusion-fx/shaderlib.js.
// usage: node mklib.mjs <bundled.glsl> <out.js>
import fs from 'node:fs';
const [src, out] = process.argv.slice(2);
let s = fs.readFileSync(src, 'utf8');
s = s.slice(0, s.indexOf('// ---- shader ----')).trim();
if (s.includes('`') || s.includes('${')) throw new Error('library text would break the template literal');
fs.writeFileSync(out, `// Generated from shaderlib.glsl by the shader-art-coding skill's bundler (see README). Do not edit by hand.\nexport default \`\n${s}\n\`;\n`);
console.log('wrote', out, s.split('\n').length, 'lines');

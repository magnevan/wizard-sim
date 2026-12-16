import { launchChrome } from './serve.mjs';
import { startLab } from './lab-page.mjs';
const lab = await startLab('index', 5296, 'DEV_URL');
try {
  const browser = await launchChrome({ headless: true, protocolTimeout: 900000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(lab.url('shot=opening-start&cam=14'), { waitUntil: 'load', timeout: 300000 });
  await page.waitForFunction('window.__ready === true || !!window.__error', { timeout: 900000, polling: 2000 });
  const r = await page.evaluate(async () => {
    const { world, view } = window.wizardSim, b = world.bodies;
    b.x[0] = 162; b.y[0] = 9.25; b.x[1] = 164; b.y[1] = 9.25;
    view.beforeStep(world); view.camera.reset();
    for (let f = 0; f < 3; f++) { view.draw(world, 1, 0); await new Promise((r) => setTimeout(r, 60)); }
    const mood = await import('/src/lab/mood.ts');
    const orig = view.constructor.prototype.draw;
    mood.MOOD_U.mdFeet.value[2].set(540, 244, 0, 4);
    mood.MOOD_U.mdFeet.value[3].set(530, 240, 0, 4);
    view.renderer.render(view.scene, view.camera.cam);
    const gl = view.renderer.getContext(); const progs = view.renderer.info.programs;
    let withFeet = 0, withLeaf = 0, n = 0;
    for (const pr of progs) { n++; const src = gl.getShaderSource(pr.fragmentShader); if (src.includes('clFeet[i]')) withFeet++; if (src.includes('leafShade(clW)')) withLeaf++; }
    const under = [];
    view.scene.traverse((o) => {
      if (!o.isMesh || !o.visible || o.isSkinnedMesh) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      if (bb.min.x <= 538 && bb.max.x >= 538 && bb.min.z <= 243 && bb.max.z >= 243 && bb.max.y >= -0.3 && bb.min.y <= 0.3) under.push({ t: o.material.transparent, ty: o.material.type, y: [+bb.min.y.toFixed(2), +bb.max.y.toFixed(2)], key: o.material.customProgramCacheKey?.().slice(0, 80), cl: (o.material.onBeforeCompile + '').includes('cloud') || (o.material.onBeforeCompile + '').includes('prev.call') });
    });
    window.__dbg = { n, withFeet, withLeaf, under };
    return { dbg: window.__dbg, feet: mood.MOOD_U.mdFeet.value.map((v) => v.toArray()), shade: mood.MOOD_U.mdShade.value.toArray(), active: Array.from(world.seats.active).slice(0, 4), kind: Array.from(b.kind).slice(0, 4), contact: view.mood.contact };
  });
  console.log(JSON.stringify(r));
  await page.screenshot({ path: 'C:/Users/mvikj/AppData/Local/Temp/claude/mr/feet.png' });
  await browser.close();
} finally { lab.stop(); }

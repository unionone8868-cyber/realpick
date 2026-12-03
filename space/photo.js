/* 스토어핏 사진 품질 렌더: 지금 화면(three r128)을 glb로 넘겨 받아 경로 추적(three-gpu-pathtracer)으로 빛 번짐·모서리 그늘까지 계산한다 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WebGLPathTracer, DenoiseMaterial } from 'three-gpu-pathtracer';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

function skyTex() {
  // 위는 밝은 흰 하늘, 수평선은 약간 따뜻하게, 아래는 어두운 회색: 천장이 없는 단면 모형을 위에서 비추는 부드러운 빛
  const W = 128, H = 64, d = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1); // 0 = 아래, 1 = 위
    let c;
    if (t > .5) { const k = (t - .5) / .5; c = [1.0 + .25 * k, 1.0 + .26 * k, 1.0 + .3 * k]; }
    else { const k = t / .5; c = [.35 + .6 * k, .34 + .6 * k, .32 + .6 * k]; }
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 1; }
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export async function run(o) {
  const { canvas, glb, cam, sun, width, height, samples = 400, onProgress } = o;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(width, height, false);
  if (!(o.dbg && o.dbg.includes('notm'))) renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = o.exposure || 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const gltf = await new GLTFLoader().parseAsync(glb, '');
  const scene = new THREE.Scene();
  if (o.dbg && o.dbg.includes('mini')) {
    const bb = new THREE.Box3().setFromObject(gltf.scene), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const g = new THREE.Group(), wm = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: .9 });
    const add = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wm); m.position.set(x, y, z); g.add(m); };
    add(sz.x, .02, sz.z, c.x, -.01, c.z); add(sz.x, 3, .15, c.x, 1.5, bb.min.z); add(.15, 3, sz.z, bb.min.x, 1.5, c.z); add(.15, 3, sz.z, bb.max.x, 1.5, c.z); add(2, 1, 1, c.x, .5, c.z);
    scene.add(g);
  } else scene.add(gltf.scene);
  scene.traverse(m => {
    if (!m.isMesh) return;
    const mt = m.material;
    if (o.dbg && o.dbg.includes('notex') && mt) { mt.map = mt.normalMap = mt.roughnessMap = mt.metalnessMap = null; mt.needsUpdate = true; }
    if (o.dbg === 'nonorm' && mt) { mt.normalMap = null; mt.needsUpdate = true; }
    if (o.dbg && o.dbg.includes('noglass') && mt && mt.transparent) { m.visible = false; return; }
    if (mt && mt.transparent && mt.opacity < .7) { // 유리: 투과 재질로
      const g = new THREE.MeshPhysicalMaterial({ color: mt.color, roughness: .02, metalness: 0, transmission: 1, ior: 1.5, thickness: .01, transparent: false });
      g.color.lerp(new THREE.Color(1, 1, 1), .6); m.material = g;
    }
  });
  scene.environment = skyTex();
  if (o.dbg && o.dbg.includes('flat')) { const d = new Float32Array(16 * 8 * 4).fill(1); const e = new THREE.DataTexture(d, 16, 8, THREE.RGBAFormat, THREE.FloatType); e.mapping = THREE.EquirectangularReflectionMapping; e.needsUpdate = true; scene.environment = e; }
  scene.environmentIntensity = o.envI || .9;
  scene.background = new THREE.Color().setRGB(1.75, 1.77, 1.84);
  const dl = new THREE.DirectionalLight(0xfff1dc, o.sunI || 1.6);
  if (o.dbg && o.dbg.includes('nosun')) dl.intensity = 0;
  dl.position.set(sun[0], sun[1], sun[2]); dl.target.position.set(sun[3], sun[4], sun[5]); scene.add(dl, dl.target);

  const camera = new THREE.PerspectiveCamera(cam.fov, width / height, .05, 500);
  camera.position.fromArray(cam.pos); camera.quaternion.fromArray(cam.quat);
  if (o.dbg && o.dbg.includes('small')) { gltf.scene.scale.setScalar(.25); camera.position.multiplyScalar(.25); dl.position.multiplyScalar(.25); dl.target.position.multiplyScalar(.25); camera.near = .01; camera.updateProjectionMatrix(); }
  if (o.dbg && o.dbg.includes('big')) { gltf.scene.scale.setScalar(4); camera.position.multiplyScalar(4); camera.far = 2000; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();

  const pt = new WebGLPathTracer(renderer);
  if (!(o.dbg && o.dbg.includes('defaults'))) {
  pt.tiles.set(o.tiles || 2, o.tiles || 2);
  if (o.dbg && o.dbg.includes('tile1')) pt.tiles.set(1, 1);
  pt.filterGlossyFactor = .5;
  pt.minSamples = 1;
  pt.renderScale = o.dbg && o.dbg.includes('full') ? 1 : (o.scale || .6);
  pt.dynamicLowRes = false;
  pt.renderToCanvas = true;
  pt.bounces = o.dbg && o.dbg.includes('b1') ? 1 : (o.bounces || 5);
  pt.transmissiveBounces = 4;
  }
  if (!(o.dbg && o.dbg.includes('defaults'))) renderer.setClearColor(0xffffff, 0);
  for (const kv of (new URLSearchParams(location.search).get('ptset') || '').split(',').filter(Boolean)) { const [k, v] = kv.split(':'); if (k === 'tiles') pt.tiles.set(+v, +v); else if (k === 'clear') renderer.setClearColor(0xffffff, +v); else pt[k] = isNaN(+v) ? v === 'true' : +v; }
  // 잡티 줄이기: 경로 추적 결과에 가장자리 보존 블러(smart denoise)를 걸고 톤매핑
  const dm = new DenoiseMaterial();
  dm.fragmentShader = dm.fragmentShader.replace('#include <colorspace_fragment>', '#include <tonemapping_fragment>\n#include <colorspace_fragment>');
  dm.toneMapped = true; dm.needsUpdate = true;
  const dq = new FullScreenQuad(dm);
  pt.renderToCanvasCallback = (target, r) => {
    const n = Math.max(1, pt.samples);
    dm.map = target.texture; dm.uniforms.map.value = target.texture;
    dm.uniforms.sigma.value = 5.0; dm.uniforms.kSigma.value = 2.0; dm.uniforms.threshold.value = Math.max(.035, 1.0 / Math.sqrt(n));
    const ac = r.autoClear; r.autoClear = false; dq.render(r); r.autoClear = ac;
  };
  if (o.dbg && o.dbg.includes('plain')) pt.renderToCanvasCallback = (t, r, q) => { const ac = r.autoClear; r.autoClear = false; q.render(r); r.autoClear = ac; };
  window.__pt = pt; window.__ptT0 = performance.now();
  pt.setScene(scene, camera);

  let stop = false, raf = 0;
  const done = new Promise(res => {
    const step = () => {
      if (stop) return res(pt.samples);
      try { pt.renderSample(); } catch (e) { stop = true; return res(-1); }
      onProgress && onProgress(Math.floor(pt.samples), samples);
      if (pt.samples >= samples) { stop = true; return res(pt.samples); }
      raf = setTimeout(step, 8);
    };
    step();
  });
  return {
    done,
    stop() { stop = true; clearTimeout(raf); },
    dispose() { stop = true; clearTimeout(raf); try { pt.dispose(); } catch (e) { } renderer.dispose(); },
    samples: () => pt.samples,
  };
}

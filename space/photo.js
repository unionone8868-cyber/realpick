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
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = o.exposure || 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const gltf = await new GLTFLoader().parseAsync(glb, '');
  const scene = new THREE.Scene();
  scene.add(gltf.scene);
  // 경로 추적기는 재질의 반복(repeat)·오프셋을 무시하므로, 그 변환을 UV 좌표에 직접 굽는다(바닥 타일·마루 무늬가 사라지는 문제)
  scene.traverse(m => {
    if (!m.isMesh || !m.material || !m.geometry.attributes.uv) return;
    const mt = m.material, keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];
    const t = keys.map(k => mt[k]).find(x => x && (x.repeat.x !== 1 || x.repeat.y !== 1 || x.offset.x || x.offset.y || x.rotation));
    if (!t) return;
    t.updateMatrix(); const e = t.matrix.elements, g = m.geometry.clone(), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, e[0] * u + e[3] * v + e[6], e[1] * u + e[4] * v + e[7]); }
    uv.needsUpdate = true; m.geometry = g;
    const nm = mt.clone();
    for (const k of keys) if (nm[k]) { const c = nm[k].clone(); c.repeat.set(1, 1); c.offset.set(0, 0); c.rotation = 0; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true; nm[k] = c; }
    m.material = nm;
  });
  scene.traverse(m => {
    if (!m.isMesh) return;
    const mt = m.material;
    if (mt && mt.transparent && mt.opacity < .7) { // 유리: 투과 재질로
      const g = new THREE.MeshPhysicalMaterial({ color: mt.color, roughness: .02, metalness: 0, transmission: 1, ior: 1.5, thickness: .01, transparent: false });
      g.color.lerp(new THREE.Color(1, 1, 1), .6); m.material = g;
    }
  });
  scene.environment = skyTex();
  scene.environmentIntensity = o.envI || .9;
  scene.background = new THREE.Color().setRGB(1.75, 1.77, 1.84);
  const dl = new THREE.DirectionalLight(0xfff1dc, o.sunI || 1.6);
  dl.position.set(sun[0], sun[1], sun[2]); dl.target.position.set(sun[3], sun[4], sun[5]); scene.add(dl, dl.target);

  const camera = new THREE.PerspectiveCamera(cam.fov, width / height, .05, 500);
  camera.position.fromArray(cam.pos); camera.quaternion.fromArray(cam.quat);
  camera.updateMatrixWorld();

  const pt = new WebGLPathTracer(renderer);
  pt.tiles.set(o.tiles || 2, o.tiles || 2);
  // filterGlossyFactor는 켜지 않음: 이 버전에서 켜면 화소마다 고정된 얼룩(미로 무늬)이 남음
  pt.minSamples = 1;
  pt.renderScale = o.scale || 1;
  pt.dynamicLowRes = false;
  pt.renderToCanvas = true;
  pt.bounces = o.bounces || 6;
  pt.transmissiveBounces = 6;
  // 잡티 줄이기: 경로 추적 결과에 가장자리 보존 블러(smart denoise)를 걸고 톤매핑
  const dm = new DenoiseMaterial();
  dm.fragmentShader = dm.fragmentShader.replace('#include <colorspace_fragment>', '#include <tonemapping_fragment>\n#include <colorspace_fragment>');
  dm.toneMapped = true; dm.needsUpdate = true;
  const dq = new FullScreenQuad(dm);
  pt.renderToCanvasCallback = (target, r) => {
    const n = Math.max(1, pt.samples);
    dm.map = target.texture; dm.uniforms.map.value = target.texture;
    dm.uniforms.sigma.value = 5.0; dm.uniforms.kSigma.value = 2.0; dm.uniforms.threshold.value = Math.max(.025, .7 / Math.sqrt(n));
    const ac = r.autoClear; r.autoClear = false; dq.render(r); r.autoClear = ac;
  };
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

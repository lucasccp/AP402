import { THREE, root, finish, actions, colliders } from './lib.js';
import { mats, sky, vista, telas, ready, list } from './mats.js';
import { construir, lights, emis, ROOMS, X, Z } from './casa.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import luzBin from './luz.bin'; import ambBin from './amb.bin'; import { Lampadas } from './luzes.js'; import { LightProbeGrid } from 'three/addons/lighting/LightProbeGrid.js';
import { pass, mrt, output, normalView, velocity, screenUV, builtinAOContext, uniform, positionWorld, smoothstep, vec3, reflector, renderOutput, uv, vec4, cubeTexture, sRGBTransferOETF, mix, color } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';



import { criarPredio } from './predio.js'; import { MOVEL } from './nivel.js'; import { COMODOS, OPCOES, COTAS, montarUI } from './ui.js';
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast;
const $ = s => document.querySelector(s), log = t => { const e = $('#carga span'); if (e) e.textContent = t; }, tick = () => new Promise(r => setTimeout(r, 20));
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('sq:' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('sq:' + k, JSON.stringify(v)); } catch { } } };
export const H = Math.min(3, Math.max(2.35, +(new URLSearchParams(location.search).get('pd')) || store.get('pd', 2.5)));
const st = { modo: 'maquete', sala: null, hora: 'dia', opt: {}, luz: {}, olho: 1.6, alta: store.get('alta', false), cotas: false, trena: false, pt: false };
const QS = new URLSearchParams(location.search); const api = window.casa = { st, actions, H, t0: performance.now() };

let renderer, scene, camera, orbit, pipeline, aoNode, predio, grid, sun, envRT, pmrem, skies = {}, rtL = [];
const isGPU = () => renderer.backend.isWebGPUBackend;
const t00 = performance.now(); api.tempos = []; const marca = n => api.tempos.push(n + ' ' + Math.round(performance.now() - t00));
async function init() {
  log('Gerando materiais do projeto…'); await ready; await tick();
  marca('materiais'); log('Modelando os cômodos…'); construir(H); finish(); marca('modelo'); await tick();
  const req = {}; try { const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); if (ad) { st.placa = ad.info?.vendor || ''; for (const k of ['maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage', 'maxStorageBuffersPerShaderStage', 'maxStorageBufferBindingSize', 'maxBufferSize', 'maxStorageTexturesPerShaderStage', 'maxColorAttachmentBytesPerSample', 'maxTextureDimension2D', 'maxTextureArrayLayers', 'maxBindGroups']) if (ad.limits[k]) req[k] = ad.limits[k]; } } catch { }
  const fraca = v => /intel|qualcomm|arm|microsoft|imagination/i.test(v); const direto = !st.alta || MOVEL || QS.has('simples') || !navigator.gpu || fraca(st.placa);
  renderer = new THREE.WebGPURenderer({ canvas: $('#tela'), antialias: direto, forceWebGL: QS.has('gl'), requiredLimits: req, powerPreference: 'high-performance', trackTimestamp: false }); await renderer.init(); { const ai = renderer.backend.device?.adapterInfo || {}; st.placa = ai.vendor || st.placa; st.fraco = !isGPU() || /intel|qualcomm|arm|microsoft/i.test(st.placa) || MOVEL || QS.has('leve'); st.simples = direto || !isGPU(); st.pr = st.simples ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 2); st.prCheia = st.pr; }
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setPixelRatio(st.pr);
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(60, 1, .04, 900); api.camera = camera; api.scene = scene; api.renderer = renderer;
  scene.add(root); root.traverse(o => { if (o.isMesh) o.userData.mat = o.material; });
  orbit = new OrbitControls(camera, renderer.domElement); orbit.enableDamping = true; orbit.maxPolarAngle = 1.45; orbit.minDistance = 1.5; orbit.maxDistance = 30; orbit.target.set(2.95, .6, 4.75); api.orbit = orbit;
  for (const a of actions) { a.cur = a.open ? 1 : 0; a.tgt = a.cur; if (a.kind !== 'custom') apply(a); }
  marca('bvh'); log('Acendendo as luzes…'); await tick(); setupLights(); setupMirrors(); setupPost(); resize(); addEventListener('resize', resize);
  for (const [g] of Object.entries(OPCOES)) setOpt(g, store.get(chave(g), OPCOES[g].ini), true);
  fundos.dia = GERAR ? sky('dia') : await vista('vista_dia'); setHora('dia', true); montarUI(api, ctl); setModo('maquete', true);
  log('Preparando os cômodos…'); await tick(); pmrem = new THREE.PMREMGenerator(renderer); bakeAll(); marca('luz'); await tick(); { const p = camera.position.clone(), q = camera.quaternion.clone(); setModo('dentro', true); chegando = false; tw = null; fundo(); camera.position.set(4.9, 1.5, 3.6); camera.lookAt(1, 1.2, 2.6); camera.updateMatrixWorld();
    // desenha tudo uma vez, inclusive o que está fora de vista, para não travar ao entrar nos cômodos
    const fc = [], oc = []; scene.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; fc.push(o); } if (!o.visible && o.name.startsWith('opt:')) { o.visible = true; oc.push(o); } }); pipeline.render(); await gpuLivre(); await tick(); fc.forEach(o => { o.frustumCulled = true; }); oc.forEach(o => { o.visible = false; }); st.sala = null; setModo('maquete', true); camera.position.copy(p); camera.quaternion.copy(q); } pipeline.render(); marca('quadro'); await tick();
  // índice para os cliques, montado aos poucos depois de abrir
  { const gs = new Set(); root.traverse(o => { if (o.isMesh) gs.add(o.geometry); }); const it = [...gs], passo = () => { const t = performance.now(); while (it.length && performance.now() - t < 6) it.pop().computeBoundsTree(); if (it.length) setTimeout(passo, 12); else api.indice = true; }; if (!GERAR) setTimeout(passo, 300); }
  renderer.setAnimationLoop(frame); document.body.classList.add('pronto'); api.pronto = true; api.sun = sun; api.grid = grid; api.pipe = pipeline; if (GERAR) Object.assign(api, { telas, sky, assar, fotografar, ambiente });
}
// ------------------------------------------------ luzes
const zonas = { hall: [3.3, 5.76, 3.0, 4.31, .5], corredor: [3.43, 4.36, 4.0, 6.06, .35], banho: [4.48, 5.76, 4.44, 6.86, .01], closet: [4.48, 5.76, 6.98, 9.41, .01], casal: [1.38, 4.36, 6.05, 9.41, .01], infantil: [.13, 3.31, 4.43, 6.86, .01], cozinha: [2.63, 5.26, .13, 2.6, .6], sala: [1.58, 5.76, 1.0, 4.31, .5], varanda: [0, 1.58, 1.0, 4.31, .1], lavanderia: [0, 2.5, 0, 2.6, .1] };
const lote = new Lampadas(); api.lote = lote;
function setupLights() {
  sun = new THREE.DirectionalLight(0xfff0da, 9); sun.castShadow = true; sun.shadow.mapSize.setScalar(st.simples ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: .5, far: 40 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .012; sun.target.position.set(3, 0, 4.7); scene.add(sun, sun.target);
  const add = (l, room, i, z) => { l.userData = { ...l.userData, room, i }; rtL.push(l); if (l.castShadow) scene.add(l); else { l.userData.zona = zonas[z || room]; lote.itens.push(l); } return l; }; scene.add(lote);
  const S = (p, room, i, sh, t = [p[0], 0, p[2]], ang = 1.22) => { const l = new THREE.SpotLight(0xf6f6ff, i * .62, 9, ang, 1, 1.6); l.position.set(...p); l.target.position.set(...t); scene.add(l.target); if (sh && !st.simples) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = .05; l.shadow.bias = -.0012; l.shadow.normalBias = .02; l.shadow.radius = 4; } return add(l, room, i * .62, sh ? null : room); };
  const y = H - .03; S([2.9, y, 3.0], 'sala', 15, 1); S([4.1, y, 1.25], 'cozinha', 14, 1); S([.85, y, 2.9], 'varanda', 9, 1); S([1.2, y, 1.1], 'lavanderia', 8, 1); S([1.7, y, 5.6], 'infantil', 11, 1); S([2.9, y, 7.9], 'casal', 13, 1); S([5.0, y, 3.7], 'hall', 8); S([3.9, y, 5.1], 'corredor', 5.5); S([4.95, y, 5.3], 'banho', 11); S([4.9, y, 7.9], 'closet', 8);
  for (const d of lights) {
    if (d.t === 'led') { const n = d.L > 2 ? 3 : 1; for (let i = 0; i < n; i++) { const l = new THREE.PointLight(0xffecd2, .55 * d.k * (n > 1 ? .7 : 1.6), 1.9, 1.7); l.position.set(...d.p); l.position[d.ax] += n > 1 ? (i - 1) * d.L / 3 : 0; add(l, d.room, l.intensity, d.room); } }
    if (d.t === 'pend') { const l = new THREE.PointLight(0xffdcae, 1.6, 4, 1.8); l.position.set(...d.p); add(l, 'sala', 1.6, 'sala'); }
    if (d.t === 'nuvem') { const l = new THREE.PointLight(0xffe2bd, 2.6, 6, 1.8); l.position.set(...d.p); add(l, 'nuvem', 2.6, 'infantil'); }
  }
  // iluminação padrão fixa: abajures e nuvem ficam sempre acesos
  for (const a of [...actions]) { const { abajur, nuvem } = a.g.userData; if (!abajur && !nuvem) continue; if (abajur) { const l = new THREE.PointLight(0xffcf94, .45, 2.2, 1.8); l.position.set(...abajur); l.position.y -= .05; (api.abajures ||= []).push([l, l.position.clone()]); add(l, 'casal', .45, 'casal'); } actions.splice(actions.indexOf(a), 1); delete a.g.userData.action; }
  posAbajur();
  for (const k in emis) if (k.endsWith(':nuvem')) emis[k].userData.room = 'nuvem';
}
function aplicarLuz() {
  const q = HORAS[hora()], k = q.lamp;
  for (const l of rtL) { l.intensity = l.userData.i * k; }

  for (const n in emis) { const m = emis[n]; m.emissiveIntensity = m.userData.e * .35; }
}
const HORAS = { dia: { sol: 9, cor: 0xfff9f2, dir: [-9, 8.2, 1.2], ceu: 2.7, exp: 1.02, lamp: .95 }, tarde: { sol: 9, cor: 0xffcfa0, dir: [-10, 3.4, -2.2], ceu: 1.35, exp: 1.0, lamp: .95 }, noite: { sol: 0, cor: 0xffffff, dir: [-9, 8, 1], ceu: .55, exp: 1.05, lamp: 1 } };
const papel = { dia: 0xdfe3e6, tarde: 0xd9c5b2, noite: 0x20242c };
// sol: perto cobre o apartamento com nitidez; no modo Prédio cobre a torre inteira
function alcanceSol() { const g = st.modo === 'predio', q = HORAS[hora()], k = g ? 9 : 1, R = g ? 68 : 7, c = sun.shadow.camera; sun.position.set(3 + q.dir[0] * k, q.dir[1] * k, 4.7 + q.dir[2] * k); Object.assign(c, { left: -R, right: R, top: R, bottom: -R, near: .5, far: g ? 260 : 40 }); c.updateProjectionMatrix(); sun.shadow.normalBias = g ? .09 : .012; sun.updateMatrixWorld(); predio?.traverse(o => { if (o.isMesh) o.castShadow = g && !['aceso', 'marca'].includes(o.name); }); }
let chegando = false; // ao entrar vindo da maquete, o prédio só aparece quando a câmera já está dentro
const fora = () => st.modo === 'dentro' || st.modo === 'predio';
const fundos = {}, FORTE = 1.15; // vistas da janela já com prédio, piscina e vizinhos
function fundo(ceu) { const h = hora(), q = HORAS[h], d = ceu || fora(), pr = st.modo === 'predio' && !ceu; scene.background = pr ? fundos.ceu : d ? fundos[h] : new THREE.Color(papel[h]); scene.backgroundIntensity = pr ? q.ceu * .62 : d ? q.ceu * .62 * FORTE : 1; if (predio) { predio.visible = pr; predio.userData.marca.visible = pr; } }
const expo = () => { renderer.toneMappingExposure = HORAS[hora()].exp * (st.modo === 'dentro' ? 1 : st.modo === 'predio' ? (hora() === 'noite' ? 1.5 : hora() === 'tarde' ? .72 : .44) : .47); };
// a vista do prédio é sempre de dia; a hora vale para dentro do apartamento
const hora = () => st.modo === 'predio' ? 'dia' : st.hora;
function aplicarHora() { const h = hora(), q = HORAS[h]; fundo(); predio?.userData.hora(h); sun.color.set(q.cor); sun.intensity = q.sol; alcanceSol(); expo(); aplicarLuz(); }
async function setHora(h, quiet) { if (!fundos[h]) fundos[h] = GERAR ? sky(h) : await vista('vista_' + h); st.hora = h; ctl.refresh?.(); aplicarHora(); if (!quiet) bakeAll(); wake(); }
// ------------------------------------------------ luz indireta em tempo real
const tetos = [...root.children].filter(o => o.name === 'teto');
let nBake = 0;
function prepararLuz() { // teto fechado e lâmpadas pequenas atenuadas; devolve a função que desfaz
  const ch = []; root.traverse(o => { if (o.name === 'teto' && !o.visible) { o.visible = true; ch.push(o); } }); fundo(true); if (ch.length) shadows();
  const e = Object.values(emis).map(m => [m, m.emissiveIntensity]); e.forEach(([m, v]) => { m.emissiveIntensity = v * .1; }); const mm = mirrors.map(m => { const v = m.visible; m.visible = false; return v; }); const lv = linhas.visible; linhas.visible = false;
  return () => { linhas.visible = lv; mirrors.forEach((m, k) => m.visible = mm[k]); e.forEach(([m, v]) => { m.emissiveIntensity = v; }); ch.forEach(o => { o.visible = false; }); fundo(); if (ch.length) shadows(); };
}
function comLuzDeFora(fn) { const fim = prepararLuz(); try { fn(); } catch (x) { console.warn('luz', x); } fim(); }
const gpuLivre = () => renderer.backend.device?.queue.onSubmittedWorkDone() ?? Promise.resolve();
// A luz refletida vem pronta no arquivo (luz.bin): uma grade por horário, com as lâmpadas acesas.
// gerar.mjs refaz o cálculo; nenhum aparelho precisa fazer isso ao abrir.
const GN = [16, 5, 25], GD = 7 * (GN[2] + 2), GL = GN[0] * GN[1] * GD * 4, GH = ['dia', 'tarde', 'noite'], salas = ['sala', 'cozinha', 'varanda', 'lavanderia', 'hall', 'corredor', 'banho', 'infantil', 'casal', 'closet'];
let luzTex = null, luzSrc = null;
function bakeAll() {
  if (!luzSrc) { const b = luzBin.buffer.slice(luzBin.byteOffset, luzBin.byteOffset + luzBin.byteLength), h = new Uint16Array(b); luzSrc = h; }
  if (!grid) { grid = new LightProbeGrid(6.25, H + .3, 9.95, ...GN); grid.position.set(2.94, H / 2, 4.77); grid.updateBoundingBox(); luzTex = new THREE.Data3DTexture(new Uint16Array(GL), GN[0], GN[1], GD); luzTex.type = THREE.HalfFloatType; luzTex.format = THREE.RGBAFormat; luzTex.minFilter = luzTex.magFilter = THREE.LinearFilter; grid.texture = luzTex; scene.add(grid); }
  if (luzSrc.length >= 3 * GL) luzTex.image.data.set(luzSrc.subarray(GH.indexOf(hora()) * GL, (GH.indexOf(hora()) + 1) * GL));
  luzTex.needsUpdate = true; shadows(); reflexos(); wake();
}
const b64 = u => { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
async function assar(h) { if (!GERAR) return; // blocos pequenos, esperando a placa terminar cada um
  const total = GN[0] * GN[1] * GN[2], dev = renderer.backend.device; grid?.removeFromParent(); const g = new LightProbeGrid(6.25, H + .3, 9.95, ...GN); g.position.set(2.94, H / 2, 4.77); scene.add(g); await setHora(h, true); shadows(); const fim = prepararLuz();
  for (let p = 0; p < 4; p++) for (let s0 = 0; s0 < total; s0 += 16) { g.bake(renderer, scene, { cubemapSize: 16, near: .02, far: 60, bounces: 0, pass: p, start: s0, count: Math.min(16, total - s0) }); await dev.queue.onSubmittedWorkDone(); }
  fim(); const t = renderer.backend.get(g._renderTarget.texture).texture, b = dev.createBuffer({ size: 256 * GN[1] * GD, usage: 9 }), e = dev.createCommandEncoder(); e.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: 256, rowsPerImage: GN[1] }, [GN[0], GN[1], GD]); dev.queue.submit([e.finish()]); await b.mapAsync(1);
  const m = new Uint8Array(b.getMappedRange()), o = new Uint8Array(GL * 2); for (let r = 0; r < GN[1] * GD; r++) o.set(m.subarray(r * 256, r * 256 + GN[0] * 8), r * GN[0] * 8); return b64(o);
}
// cubo fotografado de um ponto → imagem panorâmica (só na geração)
async function panorama(pos, tam, W, ldr) {
  const rt = new THREE.CubeRenderTarget(tam, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(.05, 900, rt); cc.position.set(...pos); scene.add(cc); cc.update(renderer, scene); cc.removeFromParent();
  const fi = uv().x.sub(.5).mul(Math.PI * 2), te = uv().y.sub(.5).mul(ldr ? -Math.PI : Math.PI), dir = vec3(fi.cos().mul(te.cos()), te.sin(), fi.sin().mul(te.cos())); const cor = cubeTexture(rt.texture, dir).rgb, mt = new THREE.NodeMaterial(); mt.fragmentNode = vec4(ldr ? sRGBTransferOETF(cor.div(ldr).clamp(0, 1)) : cor, 1);
  const alvoRT = new THREE.RenderTarget(W, W / 2, { type: ldr ? THREE.UnsignedByteType : THREE.HalfFloatType, depthBuffer: false }), qm = new THREE.QuadMesh(mt); renderer.setRenderTarget(alvoRT); qm.render(renderer); renderer.setRenderTarget(null); return renderer.readRenderTargetPixelsAsync(alvoRT, 0, 0, W, W / 2);
}
async function fotografar(h) { if (!GERAR) return; // vista da janela: prédio, piscina e vizinhos
  predio ||= criarPredio(H, false); scene.add(predio); st.modo = 'dentro'; st.hora = h; fundos[h] = sky(h); const q = HORAS[h]; predio.userData.hora(h); aplicarHora(); { const k = 9, R = 68, c = sun.shadow.camera; sun.position.set(3 + q.dir[0] * k, q.dir[1] * k, 4.7 + q.dir[2] * k); Object.assign(c, { left: -R, right: R, top: R, bottom: -R, near: .5, far: 260 }); c.updateProjectionMatrix(); sun.shadow.normalBias = .09; sun.updateMatrixWorld(); predio.traverse(o => { if (o.isMesh) o.castShadow = o.name !== 'aceso' && o.name !== 'marca'; }); shadows(); }
  scene.backgroundIntensity = q.ceu * .62; predio.visible = true; predio.userData.marca.visible = false; root.visible = false; const px = await panorama([-.5, 1.5, 4.7], 2048, 4096, q.ceu * .62 * FORTE); root.visible = true; predio.visible = false; const c = document.createElement('canvas'); c.width = 4096; c.height = 2048; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, 4096 * 2048 * 4), 4096), 0, 0); return c;
}
async function ambiente(h) { if (!GERAR) return; st.modo = 'dentro'; await setHora(h, true); bakeAll(); const fim = prepararLuz(); const px = await panorama([3.6, 1.5, 2.9], 256, 256); fim(); return b64(new Uint8Array(px.buffer, px.byteOffset, 256 * 128 * 8)); }
api.R = THREE.Raycaster;
// ambiente refletido em metais e vidros: pronto no arquivo, um por horário
const AW = 256, AB = AW * AW / 2 * 4, ambs = {};
function reflexos() {
  if (ambBin.length < AB * 6) return; const h = hora(); if (!ambs[h]) { const o = ambBin.byteOffset + GH.indexOf(h) * AB * 2, t = new THREE.DataTexture(new Uint16Array(ambBin.buffer.slice(o, o + AB * 2)), AW, AW / 2, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; ambs[h] = pmrem.fromEquirectangular(t).texture; t.dispose(); }
  for (const m of list) if (m.userData.env && m.envMap !== ambs[h]) { const first = !m.envMap; m.envMap = ambs[h]; m.envMapIntensity = 1; if (first) m.needsUpdate = true; }
}
const shadows = () => scene.traverse(l => { if (l.isLight && l.castShadow) { l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; } });
// ------------------------------------------------ espelhos
const mirrors = [];
function setupMirrors() {
  if (st.simples) { // no celular o reflexo vem da sala; no banho (sem vista para ela) fica um reflexo claro de parede
    root.traverse(o => { if (!o.isMesh || o.material.name !== 'espelhoB') return; const nm = new THREE.MeshBasicNodeMaterial(); nm.colorNode = mix(color(0x8f9595), color(0xd5d9d8), smoothstep(5.9, 6.9, positionWorld.y.add(positionWorld.z))); nm.name = 'espelhoB'; o.material = o.userData.mat = nm; o.castShadow = false; }); return; }
  const def = { espelhoH: [[5.33, 1.22, ROOMS.k.zS - .0201], Math.PI], espelhoB: [[ROOMS.k.xEnt - .0301, 1.5, 4.85], -Math.PI / 2], espelhoC: [[ROOMS.k.xW0 + .0221, 1, 8.35], Math.PI / 2] };
  root.traverse(o => { const d = o.isMesh && def[o.material.name]; if (!d) return; const r = reflector({ resolutionScale: .6, bounces: false, generateMipmaps: false }); r.target.position.set(...d[0]); r.target.rotation.y = d[1]; scene.add(r.target);
    const nm = new THREE.MeshBasicNodeMaterial(); nm.colorNode = r.rgb.mul(.94); nm.name = o.material.name; o.material = o.userData.mat = nm; o.castShadow = false; mirrors.push(o); });
}
// ------------------------------------------------ pós-processamento
function setupPost() {
  if (st.simples) { pipeline = { render: () => renderer.render(scene, camera) }; return; }
  pipeline = new THREE.RenderPipeline(renderer); pipeline.outputColorTransform = false;
  const pre = pass(scene, camera); pre.transparent = false; pre.setMRT(mrt({ output: normalView, velocity }));
  const d = pre.getTextureNode('depth'), n = pre.getTextureNode(), v = pre.getTextureNode('velocity');
  aoNode = ao(d, n, camera); aoNode.resolutionScale = st.fraco ? .5 : 1; aoNode.radius.value = .35; aoNode.scale.value = 1.1; aoNode.samples.value = st.fraco ? 8 : 16; aoNode.useTemporalFiltering = true;
  const sp = pass(scene, camera); sp.contextNode = builtinAOContext(aoNode.getTextureNode().sample(screenUV).r.mul(.72).add(.28));
  const t = traa(sp, d, v, camera); t.useSubpixelCorrection = false; pipeline.outputNode = renderOutput(t.add(bloom(t, .1, .4, 1.6)));
}
let pe0 = innerWidth < innerHeight; function resize() { const w = innerWidth, h = innerHeight; const virou = pe0 !== w < h; pe0 = w < h; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); if (virou && api.pronto) st.modo === 'dentro' ? irPara(st.sala, st.vista) : setModo(st.modo); wake(); }
let lastMove = performance.now(); let feitos = 0; const wake = () => { lastMove = performance.now(); feitos = 0; }; api.wake = wake;
// ------------------------------------------------ animação de peças
const q0 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
function apply(a) { const e = a.cur * a.cur * (3 - 2 * a.cur); if (a.kind === 'rot') a.g.quaternion.setFromAxisAngle(a.dir || UP, a.val * e); else if (a.kind === 'slide') a.g.position.copy(a.home).addScaledVector(a.dir, a.val * e); else if (a.kind === 'scale') a.g.scale.y = 1 + (a.val - 1) * a.cur; }
function acionar(a) {
  a.tgt = a.tgt > .5 ? 0 : 1; a.open = a.tgt > .5; if (a.kind === 'custom') { a.cur = a.tgt; a.on?.(a.open, a.g); shadows(); }
  wake(); ctl.refresh?.();
}
// ------------------------------------------------ navegação
const cam = { p: new THREE.Vector3(), yaw: 0, pitch: 0, fov: 68 }; let tw = null; const keys = {};
const look = () => { camera.position.copy(cam.p); camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ'); if (camera.fov !== cam.fov) { camera.fov = cam.fov; camera.updateProjectionMatrix(); } };
const ang = (p, t) => { const d = new THREE.Vector3(...t).sub(new THREE.Vector3(...p)); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
async function montarPredio() {
  if (api.montando) return; api.montando = true; ctl.aviso('Montando o prédio…', 60000); await new Promise(r => setTimeout(r, 60));
  fundos.ceu = await vista('ceu'); predio = criarPredio(H, true); predio.visible = false; scene.add(predio); api.predio = predio; await tick(); api.montando = false; setModo('predio'); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await gpuLivre(); $('#aviso').classList.remove('on');
}
function setModo(m, quiet) { if (m === 'predio' && !predio) return montarPredio();
  const was = st.modo; st.modo = m; chegando = m === 'dentro' && was !== 'dentro' || (m === 'dentro' && chegando); fundo(); expo(); root.traverse(o => { if (o.name === 'teto' || o.name === 'pendente') o.visible = fora(); }); if ((was === 'predio') !== (m === 'predio') && st.hora !== 'dia') { aplicarHora(); bakeAll(); } alcanceSol(); shadows(); orbit.enabled = m !== 'dentro'; document.body.dataset.modo = m;
  if (m === 'maquete') { orbit.maxPolarAngle = 1.35; orbit.enableRotate = true; voar([-5.2, 9.6, 11.4], [2.95, 0, 4.75], 36, quiet); orbit.mouseButtons.LEFT = THREE.MOUSE.ROTATE; }
  if (m === 'predio') { orbit.maxPolarAngle = 1.62; orbit.enableRotate = true; orbit.maxDistance = emPe() ? 330 : 190; voar([-60, 25, 30], [2, 8, -2], 46, quiet); orbit.mouseButtons.LEFT = THREE.MOUSE.ROTATE; } else orbit.maxDistance = emPe() ? 75 : 40;
  if (m === 'planta') { voar([2.95, 23.5, 5.151], [2.95, 0, 5.15], 30, quiet); orbit.mouseButtons.LEFT = THREE.MOUSE.PAN; }
  if (m === 'dentro' && was !== 'dentro' && !st.sala) irPara('sala'); ctl.refresh?.(); wake();
}
// tela em pé: abre a lente até ver uns 66° de largura (sem passar de 104° na altura) e recua um pouco dentro do cômodo
const emPe = () => innerWidth < innerHeight, lente = f => emPe() ? Math.min(104, Math.max(f * 1.18, 2 * Math.atan(Math.tan(33 * Math.PI / 180) * innerHeight / innerWidth) * 180 / Math.PI)) : Math.min(85, f);
const recuo = (p, t, area) => { const em = (x, z) => area.some(([a, b, c, d]) => x > a + .15 && x < b - .15 && z > c + .15 && z < d - .15), dentro = em(p[0], p[2]), ok = (x, z) => livre(x, z) && (!dentro || em(x, z)); if (!emPe()) return p; const dx = p[0] - t[0], dz = p[2] - t[2], l = Math.hypot(dx, dz) || 1; let d = 0; while (d < .6 && ok(p[0] + dx / l * (d + .05), p[2] + dz / l * (d + .05))) d += .05; return [p[0] + dx / l * d, p[1], p[2] + dz / l * d]; };
function voar(p, t, fov, quiet) { orbit.enabled = false; const asp = Math.max(1, 1.55 / (innerWidth / innerHeight)) * (emPe() ? { maquete: .9, planta: .45 }[st.modo] || 1 : 1); const T = new THREE.Vector3(...t), P = new THREE.Vector3(...p).sub(T).multiplyScalar(asp).add(T); tw = { k: quiet ? 1 : 0, dur: 1.3, p0: camera.position.clone(), p1: P, q0: camera.quaternion.clone(), q1: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(P, T, UP)), f0: camera.fov, f1: fov, fim: () => { orbit.target.copy(T); orbit.enabled = st.modo !== 'dentro'; orbit.update(); } }; }
function irPara(id, v = 0) {
  const c = COMODOS.find(r => r.id === id), s = (c['cams' + st.opt.quarto] || c.cams)[v % c.cams.length]; st.sala = id; st.vista = v % c.cams.length; if (st.modo !== 'dentro') setModo('dentro');
  const [y, pi] = ang(s[0], s[1]); tw = { k: 0, dur: 1.5, p0: camera.position.clone(), p1: new THREE.Vector3(...recuo(s[0], s[1], c.area)), q0: camera.quaternion.clone(), q1: new THREE.Quaternion().setFromEuler(new THREE.Euler(pi, y, 0, 'YXZ')), f0: camera.fov, f1: lente(s[2] || 68), fim: () => { cam.p.copy(tw.p1); cam.yaw = y; cam.pitch = pi; cam.fov = tw.f1; st.olho = s[0][1]; ctl.refresh?.(); } }; wake(); ctl.refresh?.();
}
const livre = (x, z) => { const r = .17; if (x < .2 || x > 5.72 || z < .2 || z > 9.37) return false; for (const [a, b, c, d, o] of colliders) if (x > a - r && x < b + r && z > c - r && z < d + r && (!o || o.endsWith(':' + st.opt[o.split(':')[1]]))) return false; return true; };
function andar(dt) {
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + (ctl.joy?.[1] || 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + (ctl.joy?.[0] || 0), g = (keys.ArrowLeft || keys.KeyQ ? 1 : 0) - (keys.ArrowRight || keys.KeyE ? 1 : 0); if (!f && !s && !g) return; cam.yaw += g * dt * 1.7;
  const v = (keys.ShiftLeft ? 2.4 : 1.25) * dt, dx = (-Math.sin(cam.yaw) * f + Math.cos(cam.yaw) * s) * v, dz = (-Math.cos(cam.yaw) * f - Math.sin(cam.yaw) * s) * v; const stuck = !livre(cam.p.x, cam.p.z);
  if (stuck || livre(cam.p.x + dx, cam.p.z)) cam.p.x += dx; if (stuck || livre(cam.p.x, cam.p.z + dz)) cam.p.z += dz; cam.p.y += (st.olho - cam.p.y) * Math.min(1, dt * 6);
  for (const a of actions) if (a.g.userData.door && a.tgt < .5 && Math.hypot(a.g.position.x - cam.p.x, a.g.position.z - cam.p.z) < .95 && f) acionar(a); wake(); qual();
}
function qual() { const c = COMODOS.find(r => r.area.some(([a, b, d, e]) => cam.p.x > a && cam.p.x < b && cam.p.z > d && cam.p.z < e)); if (c && c.id !== st.sala) { st.sala = c.id; st.vista = -1; ctl.refresh?.(); } }
// ------------------------------------------------ ponteiro
const ray = new THREE.Raycaster(); ray.firstHitOnly = true; const mp = new THREE.Vector2(); let down = null, hover = null;
const vis = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
function alvo(e) { mp.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); camera.updateMatrixWorld(); ray.setFromCamera(mp, camera); for (const h of ray.intersectObject(root, true)) if (vis(h.object) && !(h.object.material.userData?.glass && !h.object.parent?.userData.action)) return h; }
const acao = h => { for (let o = h?.object; o; o = o.parent) if (o.userData.action) return o.userData.action; };
function ponteiro(el) {
  const pts = new Map(); let pinch = 0;
  el.addEventListener('pointerdown', e => { pts.set(e.pointerId, e); down = { x: e.clientX, y: e.clientY, m: 0 }; if (st.modo === 'dentro') el.setPointerCapture(e.pointerId); wake(); });
  el.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (p) { const dx = e.clientX - p.clientX, dy = e.clientY - p.clientY; if (down) down.m += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, e); if (st.modo === 'dentro' && !tw) { if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) cam.fov = THREE.MathUtils.clamp(cam.fov * pinch / d, 30, emPe() ? 118 : 95); pinch = d; } else { const k = cam.fov / 68 * .0032; cam.yaw += dx * k; cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * k, -1.45, 1.45); } } if (down?.m > 3) wake(); } else if (e.pointerType === 'mouse') dica(e); });
  const up = e => { pts.delete(e.pointerId); pinch = 0; if (e.type === 'pointerup' && down && down.m < 6) clique(e); down = null; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { if (st.modo === 'dentro') { e.preventDefault(); cam.fov = THREE.MathUtils.clamp(cam.fov * (1 + Math.sign(e.deltaY) * .06), 28, 92); } wake(); }, { passive: false });
  addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (/^(Key[WASDQE]|Arrow)/.test(e.code) && st.modo === 'dentro') { keys[e.code] = true; e.preventDefault(); } if (e.code === 'ShiftLeft') keys.ShiftLeft = true; }); addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
}
let hk = 0; function dica(e) { const n = performance.now(); if (n - hk < 60) return; hk = n; const h = alvo(e), a = acao(h), t = $('#dica'); hover = a; if (a && !st.trena) { t.textContent = `${a.verbs[a.tgt > .5 ? 1 : 0]} ${a.label}`; t.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 220)}px,${e.clientY + 18}px)`; t.classList.add('on'); } else t.classList.remove('on'); renderer.domElement.style.cursor = st.trena ? 'crosshair' : a ? 'pointer' : st.modo === 'dentro' ? 'grab' : 'default'; }
function clique(e) {
  const h = alvo(e); if (!h) return; if (st.trena) return medir(h.point); const a = acao(h); if (a) return acionar(a);
  if (st.modo !== 'dentro') { const c = COMODOS.find(r => r.area.some(([x0, x1, z0, z1]) => h.point.x > x0 && h.point.x < x1 && h.point.z > z0 && h.point.z < z1)); if (c) { st.sala = c.id; ctl.refresh(); } return; }
  if (h.point.y < .03) { let { x, z } = h.point; const d = new THREE.Vector3(x - cam.p.x, 0, z - cam.p.z); for (let i = 0; i < 20 && !livre(x, z); i++) { x -= d.x * .05; z -= d.z * .05; } const q = camera.quaternion.clone(); tw = { k: 0, dur: Math.min(1.4, .4 + d.length() * .3), p0: cam.p.clone(), p1: new THREE.Vector3(x, st.olho, z), q0: q, q1: q, f0: cam.fov, f1: cam.fov, fim: () => { cam.p.copy(tw.p1); qual(); } }; wake(); }
}
// ------------------------------------------------ cotas e trena
const linhas = new THREE.Group(), etiq = []; let trP = null;
function seg(a, b, txt, cls, color = 0xa04a2c) { const g = new THREE.Group(), v = b.clone().sub(a), L = v.length(), mt = new THREE.MeshBasicMaterial({ color, toneMapped: false, depthTest: false, transparent: true }); const r = cls === 'tr' ? .004 : .009; const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 6), mt); c.position.copy(a).addScaledVector(v, .5); c.quaternion.setFromUnitVectors(UP, v.clone().normalize()); g.add(c); for (const p of [a, b]) { const s = new THREE.Mesh(new THREE.SphereGeometry(r * 2.6, 12, 8), mt); s.position.copy(p); g.add(s); } g.children.forEach(o => { o.renderOrder = 99; }); linhas.add(g); const el = document.createElement('div'); el.className = 'cota ' + cls; el.textContent = txt; $('#etiquetas').append(el); etiq.push({ el, p: a.clone().lerp(b, .5), g, cls }); }
function limpa(cls) { for (let i = etiq.length; i--;) if (etiq[i].cls === cls) { etiq[i].el.remove(); linhas.remove(etiq[i].g); etiq.splice(i, 1); } }
function setCotas(v) { st.cotas = v; limpa('pl'); if (v) { const y = .035; for (const [ax, a, b, c, t] of COTAS) { const A = ax === 'x' ? new THREE.Vector3(X(a), y, Z(c)) : new THREE.Vector3(X(c), y, Z(a)), B = ax === 'x' ? new THREE.Vector3(X(b), y, Z(c)) : new THREE.Vector3(X(c), y, Z(b)); seg(A, B, t, 'pl'); } } scene.add(linhas); wake(); ctl.refresh?.(); }
function medir(p) { scene.add(linhas); if (!trP) { limpa('tr'); trP = p.clone(); seg(p, p.clone().add(new THREE.Vector3(0, .001, 0)), '1º ponto', 'tr', 0x1d6f6a); } else { limpa('tr'); seg(trP, p, trP.distanceTo(p).toFixed(2).replace('.', ',') + ' m', 'tr', 0x1d6f6a); trP = null; } wake(); }
const pv = new THREE.Vector3(); function etiquetas() { for (const e of etiq) { pv.copy(e.p).project(camera); const v = pv.z < 1 && Math.abs(pv.x) < 1.1 && Math.abs(pv.y) < 1.1; e.el.style.display = v ? '' : 'none'; if (v) e.el.style.transform = `translate(-50%,-50%) translate(${(pv.x + 1) / 2 * innerWidth}px,${(1 - pv.y) / 2 * innerHeight}px)`; } }
// ------------------------------------------------ opções do projeto
const chave = g => 'opt:' + (g === 'quarto' ? 'quarto2' : g); // chave nova: quem já abriu o site passa a ver a disposição padrão atual
const posAbajur = () => (api.abajures || []).forEach(([l, p], i) => st.opt.quarto === 'B' ? l.position.set(4.18, 1.1, i ? 7.865 : 9.19) : l.position.copy(p));
function setOpt(g, v, quiet) { st.opt[g] = v; store.set(chave(g), v); root.traverse(o => { if (o.name.startsWith('opt:' + g + ':')) o.visible = o.name.endsWith(':' + v); }); if (g === 'quarto') posAbajur(); if (!quiet) { shadows(); wake(); ctl.refresh?.(); if (g === 'quarto' && st.modo === 'dentro' && st.sala === 'casal') irPara('casal', 0); } }
// ------------------------------------------------ laço
let last = performance.now(), nSh = 0, med = 25, nMov = 0;
function frame() {
  const n = performance.now(), ant = last, dt = Math.min(.05, (n - last) / 1000); last = n; let mv = false; if (chegando && !tw) { chegando = false; fundo(); wake(); }
  if (tw) { tw.k = Math.min(1, tw.k + Math.min(.3, (n - ant) / 1000) / tw.dur); const e = tw.k < .5 ? 4 * tw.k ** 3 : 1 - (-2 * tw.k + 2) ** 3 / 2; camera.position.lerpVectors(tw.p0, tw.p1, e); camera.quaternion.slerpQuaternions(tw.q0, tw.q1, e); camera.fov = tw.f0 + (tw.f1 - tw.f0) * e; camera.updateProjectionMatrix(); if (tw.k >= 1) { const t = tw; tw.fim?.(); if (tw === t) tw = null; } mv = true; }
  else if (st.modo === 'dentro') { andar(dt); look(); } else if (orbit.enabled) { const p = camera.position.clone(); orbit.update(); if (p.distanceTo(camera.position) > 2e-4) mv = true; }
  for (const a of actions) if (a.kind !== 'custom' && a.cur !== a.tgt) { a.cur = a.tgt > a.cur ? Math.min(a.tgt, a.cur + dt * 1.7) : Math.max(a.tgt, a.cur - dt * 1.7); apply(a); mv = true; if (a.cur === a.tgt || (!st.simples && ++nSh % 3 === 0)) shadows(); }
  if (mv) wake(); etiquetas();
  // parado, para de desenhar: poupa bateria e placa
  const parado = n - lastMove; if (parado > 250 && renderer.getPixelRatio() !== st.prCheia && !api.sempre) { renderer.setPixelRatio(st.prCheia); feitos = 0; } else if (parado < 250 && renderer.getPixelRatio() !== st.pr) renderer.setPixelRatio(st.pr);
  if (parado > (st.simples ? 600 : 1800) && feitos > (st.simples ? 3 : 40) && !api.sempre) return;
  pipeline.render(); feitos++; api.quadros = (api.quadros || 0) + 1;
  // se ficar lento em movimento, reduz a resolução aos poucos
  if (mv) { const d = Math.min(200, n - (api.nAnt || n)); med = med * .92 + d * .08; if (++nMov > 25 && med > 24 && st.pr > .6) { st.pr = Math.max(.6, st.pr * .82); renderer.setPixelRatio(st.pr); med = 25; nMov = 0; } } api.nAnt = n;
}
// ------------------------------------------------ foto em alta definição
async function foto() {
  const w = st.fraco ? 1920 : 3840, h = w * 9 / 16; ctl.aviso('Salvando a imagem…'); await tick(); renderer.setAnimationLoop(null);
  try { renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); for (let i = 0; i < (st.simples ? 2 : 24); i++) { pipeline.render(); await new Promise(ok => requestAnimationFrame(ok)); } pipeline.render(); const b = await new Promise(ok => renderer.domElement.toBlob(ok, 'image/png')); api.ultima = b; if (!api.semBaixar) baixar(b); }
  finally { renderer.setPixelRatio(st.prCheia); resize(); renderer.setAnimationLoop(frame); }
}
const baixar = b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `uniq-panamby-${st.sala || st.modo}.png`; a.click(); };
const ctl = { setModo, irPara, setHora, setOpt, setCotas, acionar, foto, aviso: (t, ms = 6000) => { const e = $('#aviso'); e.textContent = t; e.classList.add('on'); clearTimeout(api.ta); api.ta = setTimeout(() => e.classList.remove('on'), ms); }, setTrena: v => { st.trena = v; trP = null; if (!v) limpa('tr'); wake(); ctl.refresh?.(); }, setAlta: v => { store.set('alta', v); location.reload(); }, setOlho: v => { st.olho = v; if (st.modo === 'dentro') { cam.p.y = v; } wake(); ctl.refresh?.(); }, setPD: v => { store.set('pd', v); location.reload(); } }; api.ctl = ctl; api.cam = cam;
ponteiro($('#tela'));
init().catch(e => { console.error(e); const c = document.createElement('canvas'), tem = !!c.getContext('webgl2'); log(tem ? 'Não foi possível iniciar o 3D: ' + e.message : 'O 3D está desligado neste navegador. Abra este link no Chrome, Edge ou Safari. Se já estiver em um deles, feche e abra o navegador de novo.'); });

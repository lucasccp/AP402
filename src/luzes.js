// Todas as lâmpadas em um único laço de shader: leve para compilar, inclusive no celular
import * as THREE from 'three'; import { If, Loop, diffuseContribution, normalWorld, NodeUpdateType, getDistanceAttenuation, positionWorld, renderGroup, smoothstep, uniform, uniformArray, vec3, vec4, float } from 'three/tsl';
const MAX = 32;
class LampadasNode extends THREE.AnalyticLightNode {
  static get type() { return 'LampadasNode'; }
  constructor(light = null) {
    super(light); const v = () => Array.from({ length: MAX }, () => new THREE.Vector4()); this.v = { pos: v(), cor: v(), dir: v(), cx: v() };
    this.u = {}; for (const k in this.v) this.u[k] = uniformArray(this.v[k], 'vec4').setGroup(renderGroup); this.n = uniform(0, 'int').setGroup(renderGroup); this.updateType = NodeUpdateType.RENDER;
  }
  update() {
    const L = this.light; let i = 0; if (!L) return;
    for (const l of L.itens) { if (!(l.intensity > 0) || i >= MAX) continue; const p = l.position, t = l.target?.position; this.v.pos[i].set(p.x, p.y, p.z, l.distance); this.v.cor[i].set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, l.decay);
      const d = t ? new THREE.Vector3().subVectors(p, t).normalize() : { x: 0, y: 1, z: 0 }; this.v.dir[i].set(d.x, d.y, d.z, l.isSpotLight ? Math.cos(l.angle) : -2); const q = l.userData.zona; if (q) this.v.cx[i].set(q[0], q[1], q[2], q[3]); else this.v.cx[i].set(-99, 99, -99, 99); i++; }
    this.n.value = i;
  }
  setup(builder) {
    const { reflectedLight } = builder.context, dif = vec3(0).toVar(), P = positionWorld, N = normalWorld;
    Loop(this.n, ({ i }) => {
      const q = this.u.cx.element(i).toVar(), s = .06;
      If(P.x.greaterThan(q.x.sub(s)).and(P.x.lessThan(q.y.add(s))).and(P.z.greaterThan(q.z.sub(s))).and(P.z.lessThan(q.w.add(s))), () => { // lâmpada de outro cômodo não custa nada
        const a = this.u.pos.element(i), c = this.u.cor.element(i), d = this.u.dir.element(i), v = a.xyz.sub(P).toVar(), dist = v.length(), w = v.normalize().toVar();
        const at = getDistanceAttenuation({ lightDistance: dist, cutoffDistance: a.w, decayExponent: c.w });
        const cone = smoothstep(d.w, 1, w.dot(d.xyz)).max(d.w.lessThan(-1.5).select(float(1), float(0)));
        const m = smoothstep(q.x.sub(s), q.x, P.x).mul(smoothstep(q.y, q.y.add(s), P.x).oneMinus()).mul(smoothstep(q.z.sub(s), q.z, P.z)).mul(smoothstep(q.w, q.w.add(s), P.z).oneMinus());
        dif.addAssign(c.xyz.mul(at).mul(cone).mul(m).mul(N.dot(w).max(0)));
      });
    });
    reflectedLight.directDiffuse.addAssign(dif.mul(diffuseContribution).mul(1 / Math.PI));
  }
}
export class Lampadas extends THREE.Light { constructor() { super(0xffffff, 1); this.isLampadas = true; this.type = 'Lampadas'; this.itens = []; } }
Lampadas.registerNode(LampadasNode);

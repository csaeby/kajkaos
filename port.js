import * as T from './three.module.min.js';
export const colors = {
  A1: '#fa4432',
  B2: '#207ff5',
  C3: '#13bd73',
  D4: '#ff851d',
  E5: '#ac58e9',
  F6: '#ffd22c',
  G7: '#03bac9',
  H8: '#e44b85',
  J9: '#647287',
};
export const slots = [
  [-8, -4.2],
  [-1.85, -4.2],
  [4.3, -4.2],
  [-8, 6.15],
  [-1.85, 6.15],
  [4.3, 6.15],
];
export const clamp = (a, b, c) => Math.min(c, Math.max(a, b));
const PI = Math.PI,
  ink = 0x172637,
  metal = 0x405265,
  white = 0xf6f5ea,
  gold = 0xffb400,
  red = 0xe9432c;
let seed = 73;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-18, 18, 10, -10, 0.1, 140);
const renderer = new T.WebGLRenderer({
  canvas: document.querySelector('#world'),
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const sun = new T.DirectionalLight(0xfff2d8, 2.36);
sun.position.set(-12, 21, -10);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 21, bottom: -21, near: 1, far: 65 });
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.00032;
sun.shadow.normalBias = 0.023;
sun.shadow.radius = 2;
scene.add(new T.HemisphereLight(0xe4f0ff, 0xcbd6f3, 1.88), sun);
const angle = 0.83;
export function resize() {
  let a = innerWidth / innerHeight,
    w = Math.max(26.6, Math.min(43, Math.max(35.5, 20.4 * a))),
    cx = 0,
    cz = 0;
  if (a <= 1) {
    w = innerWidth < 530 ? 26.4 : 30.3;
    cx = innerWidth < 530 ? -0.18 : 0.85;
    cz = 0.42;
  } else if (a < 1.46) {
    w = 35.5;
    cx = 0;
  } else if (a > 1.8) cx = (37 - w) * 0.17;
  let h = w / a;
  if (a > 2.05) {
    h = 19.7;
    w = h * a;
    cx = 0;
  }
  if (a < 0.68) cz = 0.08;
  Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
  camera.position.set(cx, angle * 55, cz + 55 * Math.sqrt(1 - angle ** 2));
  camera.lookAt(cx, 0, cz);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(3600000 / (innerWidth * innerHeight))));
  renderer.setSize(innerWidth, innerHeight, false);
}
resize();
addEventListener('resize', resize);
export function screen(x, y, z) {
  let v = new T.Vector3(x, y, z).project(camera);
  return [((v.x + 1) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2];
}
function group(p, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  p.add(g);
  g.position.set(x, y, z);
  return g;
}
const boxGeo = new T.BoxGeometry(),
  cylGeo = new T.CylinderGeometry(0.5, 0.5, 1, 12),
  materials = new Map(),
  plain = new T.MeshLambertMaterial({ vertexColors: true });
function mesh(p, geo, c, x, y, z, w = 1, h = 1, d = 1) {
  if (!materials.has(c)) materials.set(c, new T.MeshLambertMaterial({ color: c }));
  let m = new T.Mesh(geo, materials.get(c));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  p.add(m);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const box = (p, c, x, y, z, w, h, d) => mesh(p, boxGeo, c, x, y, z, w, h, d),
  cyl = (p, c, x, y, z, w, h, d = w) => mesh(p, cylGeo, c, x, y, z, w, h, d);
function rod(p, c, a, b, r) {
  let v = new T.Vector3(...a),
    u = new T.Vector3(...b),
    m = cyl(p, c, ...v.clone().lerp(u, 0.5).toArray(), r, v.distanceTo(u));
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), u.sub(v).normalize());
  return m;
}
// Bake small painted parts into one draw call per moving model.
function batch(p) {
  let pos = [],
    norm = [],
    col = [],
    idx = [],
    drop = [];
  p.updateWorldMatrix(true, true);
  const inv = p.matrixWorld.clone().invert(),
    v = new T.Vector3();
  p.traverse((o) => {
    if (!o.isMesh || o.material.map || o.material.vertexColors || !o.material.isMeshLambertMaterial) return;
    let m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld),
      n = new T.Matrix3().getNormalMatrix(m),
      g = o.geometry,
      base = pos.length / 3,
      c = o.material.color;
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(n).normalize();
      norm.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < (g.index?.count || g.attributes.position.count); i++)
      idx.push(base + (g.index ? g.index.getX(i) : i));
    drop.push(o);
  });
  for (let m of drop) m.removeFromParent();
  let geo = new T.BufferGeometry();
  for (let [k, d] of Object.entries({ position: pos, normal: norm, color: col }))
    geo.setAttribute(k, new T.Float32BufferAttribute(d, 3));
  geo.setIndex(idx);
  let m = new T.Mesh(geo, plain);
  m.castShadow = m.receiveShadow = true;
  p.add(m);
  return p;
}
function paint(w, h, draw) {
  let can = document.createElement('canvas');
  can.width = w;
  can.height = h;
  draw(can.getContext('2d'), w, h);
  let tex = new T.CanvasTexture(can);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const geoPlane = new T.PlaneGeometry();
function sheet(p, map, x, y, z, w, h, top = true, lit = false) {
  const mat = new (lit ? T.MeshLambertMaterial : T.MeshBasicMaterial)({
    map,
    transparent: !lit,
    depthWrite: lit,
  });
  let m = new T.Mesh(geoPlane, mat);
  p.add(m);
  m.scale.set(w, h, 1);
  m.position.set(x, y, z);
  if (top) m.rotation.x = -PI / 2;
  m.receiveShadow = true;
  return m;
}
function label(t, color = '#fff', size = 158) {
  return paint(512, 192, (c, w, h) => {
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = size + 'px Barlow';
    c.shadowColor = '#17223262';
    c.shadowOffsetY = 6;
    c.fillText(t, w / 2, h * 0.46, w * 0.97);
  });
}
const quay = group(scene);
const ground = paint(3072, 3072, (c, w, h) => {
  c.fillStyle = '#88929c';
  c.fillRect(0, 0, w, h);
  c.scale(64, 64);
  c.translate(38, 24);
  function rect(x, z, a, b, col) {
    c.fillStyle = col;
    c.fillRect(x, z, a, b);
  }
  for (let x = -38; x < 10; x += 4)
    for (let z = -24; z < 24; z += 4) {
      rect(x, z, 4, 4, `rgba(47,64,78,${rnd() * 0.11})`);
      rect(x, z, 4, 0.028, '#33415866');
      rect(x, z, 0.028, 4, '#33415866');
      rect(x, z + 0.03, 4, 0.018, '#e1e9f155');
      rect(x + 0.03, z, 0.018, 4, '#e1e9f155');
      for (let i = 0; i < 2; i++) {
        let px = x + rnd() * 4,
          pz = z + rnd() * 4;
        rect(px, pz, 0.08 + rnd() * 0.16, 0.04 + rnd() * 0.08, '#43536925');
      }
    }
  for (let i = 0; i < 62; i++) {
    c.beginPath();
    c.moveTo(-20 + rnd() * 30, -14 + rnd() * 28);
    let x = -20 + rnd() * 30,
      z = -14 + rnd() * 28;
    c.moveTo(x, z);
    for (let n = 0; n < 6; n++) {
      x += rnd() * 0.32;
      z += rnd() * 0.44 - 0.15;
      c.lineTo(x, z);
    }
    c.lineWidth = 0.019;
    c.strokeStyle = '#33415552';
    c.stroke();
  }
  for (let i = 0; i < 38; i++) {
    c.save();
    c.translate(rnd() * 23 - 14, rnd() * 24 - 12);
    c.rotate(rnd() * PI);
    for (let j of [-0.54, 0.54]) {
      c.beginPath();
      c.arc(0, 0, 3 + j, 0, 0.4 + rnd() * 0.7);
      c.strokeStyle = '#26344a13';
      c.lineWidth = 0.15;
      c.stroke();
    }
    c.restore();
  }
  const cream = '#fff5d5',
    yellow = '#ffc737';
  for (let i = -26; i < 5; i += 2.05) rect(i, 0.88, 1.1, 0.09, '#fdf5dbb6');
  for (let x of [-11.6, 7.48]) {
    rect(x, -18, 0.105, 15.1, yellow);
    rect(x, 4.35, 0.105, 14, yellow);
  }
  for (let z of [-8.04, 9.12]) {
    rect(-12, z, 19.5, 0.1, cream);
    for (let x = -12; x < 7; x += 1.3) rect(x, z + 0.24, 0.74, 0.07, cream);
  }
  for (let [x, z] of slots) {
    rect(x - 2.28, z - 1.6, 4.56, 3.2, '#303f501a');
    for (let u of [-1, 1])
      for (let v of [-1, 1]) {
        rect(x + u * 2.35, z + v * 1.65, -u * 0.78, -v * 0.12, cream);
        rect(x + u * 2.35, z + v * 1.65, -u * 0.12, -v * 0.72, cream);
      }
  }
  for (let x of [-11, -5.02, 1.3]) {
    c.save();
    c.translate(x, -0.25);
    c.fillStyle = '#f6f1dbbc';
    c.beginPath();
    c.moveTo(-0.78, -0.13);
    c.lineTo(0.12, -0.13);
    c.lineTo(0.12, -0.39);
    c.lineTo(0.77, 0);
    c.lineTo(0.12, 0.39);
    c.lineTo(0.12, 0.13);
    c.lineTo(-0.78, 0.13);
    c.fill();
    c.restore();
  }
  for (let i = 0; i < 9; i++) rect(-16 + i * 0.52, -1.7, 0.26, 5, '#eceee0a4');
  for (let i = 0; i < 31000; i++) {
    rect(
      -23 + rnd() * 33,
      -15 + rnd() * 30,
      rnd() * 0.066,
      rnd() * 0.05,
      rnd() > 0.5 ? '#202f4430' : '#fafafa26',
    );
  }
  for (let i = 0; i < 14; i++) {
    let x = rnd() * 21 - 13,
      z = rnd() * 24 - 12;
    if (slots.some(([a, b]) => Math.abs(a - x) < 2.9 && Math.abs(z - b) < 1.9)) continue;
    rect(x, z, 0.7, 0.32, '#465263');
    for (let j = 0; j < 8; j++) rect(x + 0.04 + j * 0.08, z + 0.04, 0.046, 0.24, '#243242');
  }
});
sheet(quay, ground, -14, 0, 0, 48, 48, true, true);
box(quay, 0x535f70, -14, -0.69, 0, 48, 1.36, 48);
for (let z = -20; z < 22; z += 0.92) {
  box(quay, 0xc3c6bd, 9.66, 0.08, z, 0.64, 0.19, 0.9);
  box(quay, ink, 9.38, 0.191, z, 0.23, 0.04, 0.925);
  box(quay, gold, 9.38, 0.22, z, 0.235, 0.025, 0.46);
}
for (let z = -18; z < 19; z += 3.6) {
  box(quay, ink, 10, -0.32, z, 0.39, 1, 0.95);
  box(quay, metal, 10.05, 0.2, z, 0.24, 0.065, 0.71);
}
for (let z of [-10.6, -7.3, -3.15, 3.6, 7, 10.8]) {
  box(quay, metal, 9.01, 0.07, z, 0.57, 0.15, 0.65);
  cyl(quay, ink, 9.01, 0.26, z, 0.32, 0.4);
  cyl(quay, gold, 9.01, 0.5, z, 0.49, 0.18);
}
const zoneTex = paint(576, 768, (c, w, h) => {
  c.fillStyle = '#705d2269';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#ffcd25';
  c.lineWidth = 18;
  c.strokeRect(9, 9, w - 18, h - 18);
  for (let y of [10, h - 57]) {
    c.fillStyle = '#263042';
    c.fillRect(10, y, w - 20, 47);
    c.save();
    c.beginPath();
    c.rect(10, y, w - 20, 47);
    c.clip();
    c.transform(1, 0, -0.7, 1, y * 0.7, 0);
    c.fillStyle = '#ffcd25';
    for (let x = 0; x < w + 80; x += 80) c.fillRect(x, y, 40, 47);
    c.restore();
  }
  c.textAlign = 'center';
  c.fillStyle = '#ffe04a';
  c.shadowColor = '#51352488';
  c.shadowOffsetY = 6;
  c.font = '90px Barlow';
  c.fillText('LASTZON', w / 2, 573, 510);
  for (let x = 126; x <= 370; x += 117) {
    c.beginPath();
    c.moveTo(x, 205);
    c.lineTo(x + 66, 205);
    c.lineTo(x + 144, 309);
    c.lineTo(x + 66, 413);
    c.lineTo(x, 413);
    c.lineTo(x + 78, 309);
    c.fill();
  }
});
const zone = sheet(scene, zoneTex, 7.12, 0.025, 0.86, 3.86, 5.25);
const water = new T.Mesh(
  geoPlane,
  new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 v;void main(){vec4 p=modelMatrix*vec4(position,1.);v=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec2 v;uniform float time;
float hash(vec2 p){return fract(sin(dot(p,vec2(56.7,18.3)))*4531.13);}
void main(){
vec2 p=v*vec2(1.7,3.8);p.x+=time*.29+.3*sin(p.y+time*.6);p.y+=.31*sin(time+p.x*.8);
vec2 f=fract(p);vec2 i=floor(p);float n=hash(i+step(f.x,f.y)*.5);
float coast=smoothstep(10.,11.7,v.x);float deep=smoothstep(10.,23.,v.x);
vec3 color=mix(vec3(.015,.64,.72),vec3(.025,.39,.61),deep)*(.87+.16*n+.038*sin(v.y*3.+time));
color*=.7+.3*coast;
if(n>.895&&f.y<.14&&f.x>.13)color+=.36+.2*sin(time*2.+i.y);
if(v.x<10.22+.16*n+.06*sin(time*2.+v.y*5.))color+=.43;
gl_FragColor=vec4(color,1.);}`,
  }),
);
water.rotation.x = -PI / 2;
water.position.y = -1;
water.scale.set(150, 150, 1);
scene.add(water);
const hull = group(scene, 14, 0, 0);
function shipLayer(col, y, h, k) {
  const s = new T.Shape();
  s.moveTo(-3, 10);
  for (let [x, z] of [
    [-3, -7],
    [-2.65, -8.6],
    [-1.4, -10.65],
    [0, -11.65],
    [1.4, -10.65],
    [2.65, -8.6],
    [3, -7],
    [3, 10],
    [2.4, 10.6],
    [-2.4, 10.6],
  ])
    s.lineTo(x, z);
  s.closePath();
  let geo = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
  geo.rotateX(PI / 2);
  mesh(hull, geo, col, 0, y, 0, k, 1, k);
}
shipLayer(0xc33627, -0.23, 0.84, 1.01);
shipLayer(0x142a43, 0.76, 1, 1);
shipLayer(0xd7dfd8, 0.84, 0.12, 0.99);
shipLayer(0x273c51, 0.89, 0.06, 0.957);
shipLayer(0x51707d, 0.93, 0.05, 0.92);
for (let u of [-1, 1]) {
  box(hull, white, 2.85 * u, 1, -0.05, 0.075, 0.16, 14);
  for (let z = -7; z < 9; z += 0.52) box(hull, white, 2.85 * u, 1.1, z, 0.042, 0.32, 0.05);
  box(hull, white, 2.85 * u, 1.28, 0.6, 0.06, 0.058, 15.4);
  for (let z = -6; z < 9; z += 2.15) {
    cyl(hull, ink, 2.58 * u, 1.02, z, 0.27, 0.25);
    cyl(hull, metal, 2.58 * u, 1.16, z, 0.38, 0.07);
  }
  if (u < 0)
    for (let z of [-7.3, 7])
      rod(quay, 0xdac6a0, [9, 0.35, z], [14 + u * 2.6, 1.2, z + Math.sign(z) * 0.86], 0.065);
  for (let z of [-8, -8.85]) {
    cyl(hull, metal, u * 0.88, 1.04, z, 0.53, 0.2);
    cyl(hull, ink, u * 0.88, 1.21, z, 0.34, 0.23);
  }
}
box(hull, 0x243b51, 0, 1, -0.2, 4.66, 0.14, 13.2);
for (let i = 0; i < 6; i++) box(hull, 0x71898e, 0, 1.08, -6.59 + i * 2.53, 4.45, 0.12, 2.36);
box(hull, 0xd1ddd9, 0, 1.85, 8.05, 4.24, 1.85, 3.04);
box(hull, white, 0, 2.84, 7.96, 5.02, 0.36, 3.1);
box(hull, 0x25445c, 0, 3.32, 7.83, 4.43, 0.68, 2.47);
for (let u of [-1, 1]) {
  for (let j = 0; j < 5; j++) box(hull, white, 2.23 * u, 3.29, 6.65 + 0.56 * j, 0.09, 0.63, 0.08);
  for (let j = -3; j <= 3; j++) box(hull, white, j * 0.62, 3.29, 7.83 + u * 1.25, 0.071, 0.64, 0.09);
}
box(hull, white, 0, 3.7, 7.87, 4.95, 0.26, 2.86);
box(hull, 0xccd9d8, 0, 3.85, 7.87, 4.52, 0.1, 2.56);
for (let u of [-1, 1]) {
  cyl(hull, red, 1.45 * u, 3.58, 9.54, 0.76, 2);
  cyl(hull, ink, 1.45 * u, 4.65, 9.54, 0.78, 0.28);
  box(hull, 0xe8a429, 1.92 * u, 3.96, 7.95, 0.38, 0.16, 0.46);
  cyl(hull, white, 1.23 * u, 4.12, 7.51, 0.49, 0.53);
}
cyl(hull, white, 0, 4.99, 7.94, 0.13, 2.35);
box(hull, white, 0, 5.53, 7.93, 1.76, 0.11, 0.14);
box(hull, red, 0.41, 5.93, 7.92, 0.76, 0.42, 0.06);
cyl(hull, gold, 0, 1.91, -9.6, 0.12, 1.96);
for (let u of [-1, 1])
  for (let z of [1, 5.6, -4.7]) {
    let ring = mesh(hull, new T.TorusGeometry(0.23, 0.071, 6, 16), 0xff5726, u * 2.61, 1.37, z);
    ring.rotation.x = -PI / 2;
    for (let v of [-1, 1]) box(hull, white, u * 2.61 + v * 0.226, 1.38, z, 0.126, 0.148, 0.137);
  }
batch(hull);
const prefabs = {};
export function container(id) {
  if (prefabs[id]) return prefabs[id].clone();
  const c = colors[id] || id,
    dark = new T.Color(c).multiplyScalar(0.64),
    light = new T.Color(c).lerp(new T.Color(0xffffff), 0.15),
    p = new T.Group(),
    w = 3.82,
    d = 1.89,
    h = 1.78;
  box(p, new T.Color(c).multiplyScalar(0.69), 0, h / 2, 0, w, h, d);
  for (let i = -9; i <= 9; i++) {
    let x = i * 0.193;
    box(p, c, x, h + 0.023, 0, 0.143, 0.055, 1.71);
    for (let u of [-1, 1]) box(p, c, x, h / 2, u * 0.954, 0.136, 1.6, 0.063);
  }
  for (let u of [-1, 1]) {
    for (let v of [-1, 1]) {
      box(p, dark, u * 1.88, 0.9, v * 0.927, 0.125, 1.82, 0.122);
      box(p, light, u * 1.88, 1.814, v * 0.927, 0.133, 0.05, 0.132);
      box(p, metal, u * 1.88, 1.844, v * 0.927, 0.06, 0.012, 0.06);
    }
    for (let j of [0.065, 1.737]) {
      box(p, c, 0, j, u * 0.949, 3.84, 0.136, 0.115);
      box(p, c, u * 1.91, j, 0, 0.08, 0.13, 1.93);
    }
    for (let k of [-0.68, -0.25, 0.25, 0.68]) {
      box(p, 0xb7bdbe, 1.94, 0.9, k, 0.048, 1.56, 0.055);
      box(p, metal, 1.97, 0.65, k, 0.05, 0.065, 0.2);
    }
    box(p, white, -1.49, 1.34, u * 0.991, 0.42, 0.21, 0.03);
    box(p, gold, 1.55, 0.37, u * 0.991, 0.2, 0.16, 0.03);
  }
  for (let u of [-1, 1]) box(p, c, u * 1.837, 1.792, 0, 0.14, 0.075, 1.87);
  box(p, white, 1.43, 1.837, 0.56, 0.52, 0.014, 0.23);
  for (let i = 0; i < 5; i++) box(p, ink, 1.25 + i * 0.065, 1.848, 0.56, 0.028, 0.01, 0.16);
  if (colors[id]) {
    let t = label(id);
    sheet(p, t, 0, 1.855, 0, 3.18, 1.48);
    sheet(p, t, 0, 0.98, 1.004, 2.15, 0.88, false);
  }
  batch(p);
  prefabs[id] = p;
  return p.clone();
}
function place(p, id, x, y, z, rot = 0, s = 1) {
  let g = container(id);
  p.add(g);
  g.position.set(x, y, z);
  g.rotation.y = rot;
  g.scale.setScalar(s);
  return g;
}
for (let [i, c] of [
  [0, '#e84b33'],
  [1, '#2979cf'],
  [4, '#ef8426'],
])
  place(hull, c, 0, 1.16, -5.33 + i * 2.53, 0, 1.08);
for (let i = 2; i < 4; i++) {
  let z = -5.33 + i * 2.53;
  for (let u of [-1, 1])
    for (let v of [-1, 1]) {
      box(hull, white, u * 1.85, 1.15, z + v * 1.01, 0.44, 0.03, 0.067);
      box(hull, white, u * 2.04, 1.15, z + v * 0.85, 0.066, 0.03, 0.38);
    }
}
let flight = null;
function land() {
  if (!flight) return;
  const { g, to } = flight;
  flight = null;
  if (g.parent) {
    hull.add(g);
    g.position.copy(to);
    g.rotation.set(0, 0, 0);
    g.scale.setScalar(1.08);
  }
}
export function loadCargo(g, n) {
  land();
  let row = [2, 3, 4, 1, 0][n];
  const to = new T.Vector3(0, n > 1 ? 3.13 : 1.16, -5.33 + row * 2.53);
  flight = { g, to, from: g.position.clone(), r: g.rotation.y, t: 0 };
}
export function unloadAnimation(dt) {
  if (!flight) return;
  const f = flight,
    progress = Math.min(1, (f.t += dt) / 0.48),
    u = progress ** 2 * (3 - 2 * progress);
  f.g.position.lerpVectors(f.from, f.to.clone().add(hull.position), u);
  f.g.position.y += Math.sin(progress * PI) * 3.1;
  f.g.rotation.y = f.r * (1 - u);
  if (u === 1) land();
}
const yard = group(scene),
  painted = ['#d4442b', '#2273bd', '#ea8028', '#38797f', '#39546e', '#b8c2c6'];
for (let x of [-18.65, -14.5])
  for (let i = -6; i <= 6; i++) {
    if (i == 0 || i == 1) continue;
    for (let j = 0; j < 1 + ((i + 7) % 2); j++)
      place(yard, painted[Math.floor(rnd() * 6)], x, j * 1.86, i * 2.18);
  }
for (let z of [-13.37, 14.2])
  for (let i = -3; i <= 2; i++) {
    if ((i === 0 && z < 0) || i === -3 || (i === 2 && z > 0)) continue;
    place(yard, painted[Math.floor(rnd() * 6)], i * 4.04 - 1, 0, z);
    if (i % 3 == 0) place(yard, painted[1], i * 4.04 - 1, 1.86, z);
  }
function cone(x, z) {
  cyl(yard, ink, x, 0.055, z, 0.46, 0.1);
  for (let i = 0; i < 4; i++)
    mesh(
      yard,
      new T.CylinderGeometry(0.136 - 0.031 * i, 0.167 - 0.031 * i, 0.14, 8),
      i === 2 ? white : 0xff5816,
      x,
      0.17 + i * 0.14,
      z,
    );
}
function barrier(x, z, rot = 0) {
  let g = group(yard, x, 0, z);
  g.rotation.y = rot;
  box(g, 0xbec5c8, 0, 0.39, 0, 2.52, 0.72, 0.44);
  box(g, 0x939da6, 0, 0.115, 0, 2.64, 0.23, 0.7);
  for (let i = -4; i <= 4; i++) box(g, i % 2 ? ink : gold, i * 0.28, 0.69, 0, 0.28, 0.18, 0.49);
  for (let i of [-1, 1]) box(g, 0xff5523, i, 0.42, 0.231, 0.25, 0.16, 0.03);
}
for (let x of [-10.3, -4.75, 1, 6.6]) {
  barrier(x, -9.6);
  if (x !== -4.75 && x !== 6.6) barrier(x, 11.86);
  cone(x + 1.6, -9.35);
}
for (let z of [-7, -3.9, 5.7, 8.8]) barrier(-11.98, z, PI / 2);
for (let [x, z] of [
  [-11.17, -2.36],
  [-11.46, 4],
  [8, -6.8],
  [8.46, -6.2],
  [8, 8.36],
  [-8.37, 10.6],
  [-7.58, 10.8],
])
  cone(x, z);
for (let z of [-11, 12.9]) {
  for (let j of [-0.35, 0.35]) box(yard, metal, -5, 0.05, z + j, 29, 0.1, 0.09);
  for (let i = 0; i < 65; i++) box(yard, 0x687482, -20 + i * 0.45, 0.022, z, 0.09, 0.04, 1.04);
}
for (let x of [-11.4, 6.9]) {
  let g = group(yard, x, 0, -11.06);
  box(g, ink, 0, 0.35, 0, 3.98, 0.59, 1.29);
  box(g, 0xed8a0a, 0, 0.96, 0, 3.7, 0.67, 1.26);
  for (let u of [-1, 1]) {
    box(g, gold, u * 0.66, 3, 0, 0.56, 4.7, 0.95).rotation.z = u * 0.26;
    box(g, ink, u * 1.27, 1.04, 0, 0.38, 0.73, 1.29);
  }
  box(g, gold, 0, 5.49, 0, 1.39, 1.3, 1.26);
  for (let j of [-0.53, 0.53]) box(g, 0xe68c15, j, 5.18, 0, 0.1, 1.67, 1.3);
  box(g, metal, 0, 3.09, 0.12, 0.17, 3.6, 0.18);
  box(g, ink, 0, 1.54, 0.14, 0.54, 0.49, 0.5);
}
function crates(x, z) {
  for (let i = 0; i < 2; i++)
    for (let j = 0; j <= 1 - i; j++) {
      let g = group(yard, x + i * 1.11, 1.02 * j, z);
      box(g, 0xb97638, 0, 0.5, 0, 1, 1, 0.95);
      for (let u of [-0.36, 0.36]) {
        box(g, 0xe6af63, u, 1, 0, 0.11, 0.08, 0.98);
        box(g, 0xe6af63, u, 0.5, 0.5, 0.1, 1, 0.11);
      }
      box(g, 0xe6af63, 0, 1, 0, 0.09, 0.08, 1.07).rotation.y = 0.63;
      box(g, white, 0.21, 1.01, 0.19, 0.16, 0.06, 0.22);
    }
}
crates(-13.88, 2.65);
crates(-11.3, 11.75);
crates(4.44, 11.73);
crates(2.44, -10);
for (let u of [-1, 1]) {
  for (let i = -3; i <= 2; i++) {
    let x = i * 4.06 - 0.7,
      z = u * 21;
    for (let j = 0; j < 2; j++) place(yard, painted[(j * 2 + i + 4) % 6], x, 0, z + u * j * 2.15);
  }
  for (let x = -14; x < 10; x += 2) box(yard, white, x, 0.023, u * 17.84, 1.14, 0.033, 0.1);
  for (let z = 15.8; z <= 24; z += 0.92) box(yard, 0xc3c6bd, 9.66, 0.08, u * z, 0.64, 0.19, 0.9);
}
function lamp(x, z) {
  box(yard, ink, x, 0.27, z, 0.61, 0.54, 0.63);
  cyl(yard, metal, x, 2.63, z, 0.14, 5.14);
  box(yard, ink, x, 5.14, z, 1.53, 0.28, 0.42);
  box(yard, white, x, 5.16, z + 0.22, 1.28, 0.19, 0.06);
}
lamp(-12.4, 3.92);
lamp(8.7, -10.65);
lamp(-12.2, -9);
for (let x of [-11.4, 6.9]) {
  box(yard, 0xffaf14, x, 6.14, 0, 0.53, 0.26, 1).position.z = -11.06;
}
box(yard, 0xf4a30f, -2.25, 6.35, -11.06, 19.5, 0.57, 1.15);
for (let j = 0; j < 25; j++) box(yard, 0xe28b12, -11.4 + j * 0.7625, 6.7, -11.06, 0.22, 0.24, 1.12);
batch(yard);
batch(quay);
export const truck = group(scene);
function tires(g, x, z) {
  for (let u of [-1, 1]) {
    let a = group(g, u * x, 0.43, z);
    a.rotation.z = PI / 2;
    cyl(a, 0x15202b, 0, 0, 0, 0.88, 0.4);
    cyl(a, 0x485468, 0, -0.212 * u, 0, 0.56, 0.05);
    cyl(a, gold, 0, -0.25 * u, 0, 0.31, 0.06);
    for (let i = 0; i < 12; i++) {
      let b = (i * PI) / 6;
      box(a, 0x29303b, 0.433 * Math.sin(b), 0, 0.433 * Math.cos(b), 0.1, 0.42, 0.045).rotation.y = b;
    }
  }
}
for (let z of [-0.65, 0.7]) tires(truck, 0.84, z);
box(truck, ink, 0, 0.54, 0, 1.68, 0.56, 2.21);
box(truck, gold, 0, 0.93, 0.12, 1.63, 0.65, 2.1);
box(truck, 0xf19305, 0, 0.72, 1.05, 1.68, 0.68, 0.58);
box(truck, ink, 0, 0.54, 1.36, 1.68, 0.27, 0.12);
for (let i = -2; i <= 2; i++) box(truck, gold, i * 0.322, 0.54, 1.43, 0.14, 0.245, 0.02).rotation.z = -0.49;
box(truck, ink, 0, 1.29, 0.87, 1.06, 0.07, 0.45);
for (let i = -2; i <= 2; i++) box(truck, metal, i * 0.17, 1.34, 0.87, 0.054, 0.03, 0.35);
box(truck, 0x184062, 0, 1.63, -0.11, 1.24, 0.94, 1.19);
box(truck, 0x49859b, 0, 1.79, -0.116, 1.27, 0.39, 1.21);
for (let u of [-1, 1]) {
  for (let v of [-1, 1]) box(truck, ink, u * 0.633, 1.65, -0.12 + v * 0.57, 0.12, 1.12, 0.105);
  box(truck, 0xff3d24, u * 0.64, 0.91, 1.36, 0.31, 0.17, 0.086);
  box(truck, gold, u * 0.83, 1.02, -0.42, 0.25, 0.25, 1.19);
  box(truck, ink, u * 0.72, 1.37, -1.13, 0.14, 2.71, 0.19);
  box(truck, metal, u * 0.71, 1.41, -1.27, 0.105, 2.61, 0.12);
  box(truck, ink, u * 0.54, 0.19, -1.93, 0.155, 0.14, 1.68);
  box(truck, 0xb0bec3, u * 0.54, 0.21, -2.56, 0.155, 0.12, 0.43);
  box(truck, ink, u * 0.65, 2.21, -0.74, 0.34, 0.23, 0.26);
  box(truck, 0xfff9c4, u * 0.65, 2.23, -0.893, 0.26, 0.17, 0.062);
}
box(truck, ink, 0, 1.05, -1.14, 1.53, 0.22, 0.21);
box(truck, ink, 0, 2.61, -1.14, 1.53, 0.16, 0.24);
box(truck, gold, 0, 2.207, -0.05, 1.62, 0.22, 1.48);
box(truck, 0xffc420, 0, 2.34, -0.05, 1.35, 0.09, 1.24);
sheet(truck, label('01', '#252e3d'), 0, 2.4, -0.14, 1.36, 0.73);
cyl(truck, ink, 0.55, 2.39, 0.42, 0.31, 0.13);
cyl(truck, 0xff6a00, 0.55, 2.52, 0.42, 0.243, 0.21);
batch(truck);
const beacon = cyl(truck, 0xffef79, 0.55, 2.66, 0.42, 0.19, 0.08);
beacon.material = new T.MeshBasicMaterial({ color: 0xffe776 });
const shadowTex = paint(128, 128, (c) => {
  let grad = c.createRadialGradient(64, 64, 16, 64, 64, 64);
  grad.addColorStop(0, '#08101d8a');
  grad.addColorStop(1, '#0c182900');
  c.fillStyle = grad;
  c.fillRect(0, 0, 128, 128);
});
sheet(truck, shadowTex, 0, 0.028, 0.05, 3.45, 3.96);
const cast = slots.map(([x, z]) => sheet(scene, shadowTex, x, 0.017, z, 5.72, 3.54));
export function stackShadows(stacks) {
  cast.forEach((s, i) => (s.visible = !!stacks[i].length));
}
const brackets = group(scene);
for (let a of [-1, 1])
  for (let b of [-1, 1]) {
    let m = box(brackets, white, 2.22 * a, 0.06, 1.34 * b, 0.86, 0.06, 0.14);
    m.material = new T.MeshBasicMaterial({ color: 0xffdf36 });
    box(brackets, white, 2.58 * a, 0.06, 1.075 * b, 0.14, 0.06, 0.67).material = m.material;
  }
export function highlight(n, y) {
  brackets.visible = n >= 0;
  if (n >= 0) brackets.position.set(slots[n][0], y, slots[n][1]);
}
export const van = group(scene);
for (let z of [-1.46, 1.28]) tires(van, 0.93, z);
box(van, ink, 0, 0.56, 0, 1.92, 0.34, 4.29);
box(van, red, 0, 1, -1.32, 1.86, 1.18, 1.43);
box(van, 0x1d3e51, 0, 1.64, -1.22, 1.82, 0.77, 1.21);
box(van, red, 0, 2.08, -1.17, 1.95, 0.16, 1.18);
box(van, white, 0, 1.39, 0.96, 2, 1.68, 2.78);
for (let u of [-1, 1]) box(van, red, u * 0.91, 2.22, 0.96, 0.14, 0.12, 2.78);
batch(van);
const dust = Array.from({ length: 14 }, () => {
  let puff = new T.Mesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: 0xf2eece, transparent: true, depthWrite: false }),
  );
  scene.add(puff);
  puff.visible = false;
  return puff;
});
let nextPuff = 0,
  emit = 0;
export function exhaust(dt, turbo) {
  emit -= dt;
  if (turbo && emit <= 0) {
    emit = 0.036;
    const puff = dust[nextPuff++ % dust.length];
    puff.visible = true;
    puff.userData.life = 0.38;
    puff.position
      .set((Math.random() > 0.5 ? 1 : -1) * 0.66, 0.25, 1.35)
      .applyQuaternion(truck.quaternion)
      .add(truck.position);
  }
  for (let puff of dust)
    if (puff.visible) {
      let t = (puff.userData.life -= dt);
      puff.visible = t > 0;
      puff.position.y += dt * 0.8;
      puff.scale.setScalar(0.36 - 0.66 * t);
      puff.material.opacity = Math.max(0, t * 1.35);
    }
}
export function draw(t, carry) {
  water.material.uniforms.time.value = t;
  hull.position.y = Math.sin(t * 1.5) * 0.043;
  beacon.visible = t % 1 < 0.52;
  zone.material.opacity = carry ? 0.9 + 0.1 * Math.sin(t * 8) : 1;
  renderer.render(scene, camera);
}

const $ = (s) => document.querySelector(s);
await Promise.all(['16px Barlow', 'italic 16px Barlow', '16px Lilita'].map((s) => document.fonts.load(s)));
const {
  scene,
  truck,
  van,
  container,
  stackShadows,
  exhaust,
  unloadAnimation,
  slots,
  clamp,
  colors,
  screen,
  highlight,
  loadCargo,
  draw,
} = await import('./port.js').catch((e) => {
  $('#loading').textContent = 'Kunde inte starta 3D. Aktivera WebGL 2 och ladda om sidan.';
  throw e;
});
const levels = [
  { time: 120, need: ['A1', 'B2', 'C3'], stacks: [['C3', 'D4'], ['A1'], ['E5'], ['F6'], [], ['B2']] },
  {
    time: 110,
    need: ['B2', 'F6', 'E5', 'D4'],
    stacks: [['F6', 'H8'], ['B2', 'G7'], ['A1'], ['E5'], ['C3', 'D4'], []],
  },
  {
    time: 100,
    need: ['G7', 'A1', 'H8', 'C3', 'F6'],
    stacks: [['F6', 'D4', 'B2'], ['H8', 'E5'], ['A1', 'J9'], [], ['C3', 'G7'], ['B2', 'D4']],
  },
];
let stage = 0,
  base = 0,
  score,
  time,
  stacks,
  manifest,
  objects = [],
  carry,
  done,
  mode,
  started,
  elapsed,
  lastDrop,
  toastTime = 0,
  sim = 0,
  target = -1,
  drop = false,
  anim = null,
  traffic,
  stun = 0,
  combo = 0;
const keys = new Set(),
  stick = { x: 0, z: 0 },
  p = { x: 0, z: 0, dx: 0, dz: 0, r: 0 },
  PI = Math.PI;
let audio,
  sound = true,
  motor,
  gain;
function audioOn() {
  if (!sound || !window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    motor = audio.createOscillator();
    motor.type = 'triangle';
    gain = audio.createGain();
    gain.gain.value = 0;
    motor.connect(gain);
    gain.connect(audio.destination);
    motor.start();
  }
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}
function fx(f, end, duration, vol = 0.09, type = 'sine') {
  if (!sound || !audio) return;
  const t = audio.currentTime,
    o = audio.createOscillator(),
    g = audio.createGain();
  o.type = type;
  o.frequency.value = f;
  o.frequency.exponentialRampToValueAtTime(end, t + duration);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  o.connect(g);
  g.connect(audio.destination);
  o.start();
  o.stop(t + duration);
}
function notify(text, secs = 1.6) {
  $('#toast').textContent = text;
  toastTime = secs;
}
function panel() {
  stackShadows(stacks);
  $('#count').textContent = done.length + '/' + manifest.length;
  $('#list').innerHTML = manifest
    .map((id) => {
      const ok = done.includes(id);
      return (
        '<div class="' +
        (ok ? 'done' : carry?.code === id ? 'held' : '') +
        '"><i class="mini" style="--c:' +
        colors[id] +
        ';--d:' +
        colors[id] +
        '99"></i><span>' +
        id +
        '</span><i class="check">' +
        (ok ? '✓' : '') +
        '</i></div>'
      );
    })
    .join('');
  $('#action').textContent = carry ? 'Släpp' : 'Lyft';
}
function stats() {
  const n = Math.max(Math.ceil(time), 0),
    str = String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  if ($('#time').textContent !== str) {
    $('#time').textContent = str;
    if (n <= 10 && n > 0) fx(730, 611, 0.12);
  }
  $('#time').classList.toggle('urgent', n <= 15);
  if ($('#points').textContent != score) $('#points').textContent = score;
}
function reset() {
  unloadAnimation(1);
  const lv = levels[stage];
  mode = 'run';
  time = lv.time;
  manifest = lv.need;
  score = base;
  done = [];
  carry = null;
  started = false;
  elapsed = 0;
  stun = 0;
  combo = 0;
  lastDrop = -99;
  anim = null;
  for (let o of objects) o.removeFromParent();
  objects = [];
  stacks = lv.stacks.map((a, i) =>
    a.map((id, j) => {
      let g = container(id);
      g.code = id;
      objects.push(g);
      scene.add(g);
      g.position.set(slots[i][0], j * 1.86, slots[i][1]);
      return g;
    }),
  );
  Object.assign(p, { x: -1.85, z: 1.04, dx: 0, dz: 0, r: 0 });
  traffic = stage === 0 ? 26 : 11;
  van.visible = false;
  van.userData.hit = false;
  $('#shade').hidden = true;
  notify('', 0);
  panel();
  stats();
  target = -1;
  drop = false;
  clearKeys();
}
function clearKeys() {
  keys.clear();
  stick.x = stick.z = 0;
  $('#pad span').style.transform = 'none';
  if (gain) gain.gain.value = 0;
}
function dialog(kind) {
  mode = kind;
  clearKeys();
  $('#shade').hidden = false;
  const help = kind === 'help',
    win = kind === 'win',
    over = kind === 'lost',
    end = win && stage === 2;
  $('#eyebrow').textContent = 'SKIFT ' + (stage + 1) + ' / 3';
  $('#headline').textContent = help
    ? 'Så spelar du'
    : win
      ? end
        ? 'Hamnmästare!'
        : 'Lasten klar!'
      : over
        ? 'Tiden är ute!'
        : 'Paus';
  const touch = getComputedStyle($('#touch')).display !== 'none';
  $('#info').innerHTML = help
    ? '<p><em>1. Kör till en container.</em> ' +
      (touch
        ? 'Styr med spaken och håll Turbo för extra fart.'
        : 'Använd WASD eller piltangenterna. Håll Shift för turbo.') +
      ' Tiden börjar när du kör.</p><p><em>2. Lyft översta lådan.</em> ' +
      (touch ? 'Tryck på Lyft eller Släpp.' : 'Tryck på mellanslag för att lyfta eller släppa.') +
      ' Flytta det som ligger i vägen till en annan ruta. Max tre i höjd.</p><p><em>3. Leverera i lastzonen.</em> Lämna koderna i valfri ordning. Flera leveranser inom 15 sekunder ger bonus. Fel last och krockar kostar tid.</p>'
    : win
      ? 'Alla ' +
        done.length +
        ' containrar ombord. Tidsbonus +' +
        Math.ceil(time) * 5 +
        '<br><em>' +
        score +
        ' poäng</em> · Rekord ' +
        best() +
        (end ? '<br>Du klarade alla tre skift!' : '')
      : over
        ? done.length + ' av ' + manifest.length + ' ombord · ' + score + ' poäng<br>Rekord ' + best()
        : 'Lasta alla containrar på manifestet innan fartyget avgår.<br><br>' +
          score +
          ' poäng · Rekord ' +
          best();
  $('#resume').textContent = win
    ? end
      ? 'Spela igen'
      : 'Nästa skift'
    : over
      ? 'Försök igen'
      : started
        ? 'Fortsätt'
        : 'Till spelet';
  $('#again').hidden = win || over;
  $('#resume').focus({ preventScroll: true });
}
function best() {
  try {
    return Number(localStorage.getItem('kajkaos-best')) || 0;
  } catch {
    return 0;
  }
}
function finish(win) {
  if (win) score += Math.ceil(time) * 5;
  if (score > best()) {
    try {
      localStorage.setItem('kajkaos-best', score);
    } catch {}
  }
  stats();
  fx(win ? 390 : 170, win ? 1100 : 45, 0.62, 0.18, 'triangle');
  dialog(win ? 'win' : 'lost');
}
function resume() {
  if (mode === 'win') {
    stage = (stage + 1) % 3;
    base = stage ? score : 0;
    reset();
  } else if (mode === 'lost') reset();
  else {
    mode = 'run';
    $('#shade').hidden = true;
    clearKeys();
  }
}
$('#resume').onclick = resume;
$('#again').onclick = reset;
$('#sound').onclick = () => {
  sound = !sound;
  $('#sound use').setAttribute('href', sound ? '#speaker' : '#mute');
  $('#sound').ariaLabel = sound ? 'Stäng av ljud' : 'Slå på ljud';
  if (sound) {
    audioOn();
    fx(500, 700, 0.13);
  } else if (gain) gain.gain.value = 0;
  $('#sound').blur();
};
$('#stop').onclick = () => {
  if (mode === 'run') dialog('pause');
};
$('#help').onclick = () => {
  if (mode === 'run') dialog('help');
};
function select() {
  target = -1;
  let min = Infinity;
  drop = !!carry && p.x >= 4.87 && Math.abs(p.z - 0.86) < 2.95;
  if (!drop)
    slots.forEach(([x, z], i) => {
      if (!carry && !stacks[i].length) return;
      const dx = x - p.x,
        dz = z - p.z;
      const near = Math.hypot(Math.max(0, Math.abs(dx) - 1.9), Math.max(0, Math.abs(dz) - 0.95));
      const d = near + 0.17 * (dx * Math.sin(p.r) + dz * Math.cos(p.r));
      if (near < 2.51 && d < min) {
        target = i;
        min = d;
      }
    });
}
function carryPos() {
  return { x: p.x - 1.6 * Math.sin(p.r), y: 1.22, z: p.z - 1.6 * Math.cos(p.r) };
}
function action() {
  if (mode !== 'run' || anim || stun > 0) return;
  audioOn();
  select();
  if (drop) {
    if (!manifest.includes(carry.code) || done.includes(carry.code)) {
      combo = 0;
      time = Math.max(0, time - 5);
      fx(150, 47, 0.3, 0.2, 'square');
      notify('Fel last! −5 s · Ställ tillbaka ' + carry.code);
      return;
    }
    combo = elapsed - lastDrop < 15 ? combo + 1 : 1;
    lastDrop = elapsed;
    const points = 100 + 25 * (combo - 1);
    score += points;
    loadCargo(carry, done.length);
    done.push(carry.code);
    carry = null;
    panel();
    stats();
    fx(490, 1040, 0.25, 0.15);
    notify('+' + points + ' poäng' + (combo > 1 ? ' · Kombo ×' + combo : ''));
    if (done.length === manifest.length) {
      notify('');
      clearKeys();
      mode = 'loadingShip';
      $('#hint').textContent = '';
      setTimeout(() => {
        if (mode === 'loadingShip') {
          unloadAnimation(1);
          finish(true);
        }
      }, 560);
    }
    return;
  }
  if (target < 0) {
    notify(carry ? 'Kör till lastzonen eller en stapel' : 'Kör närmare en container');
    return;
  }
  let stack = stacks[target];
  if (!carry) {
    carry = stack.pop();
    anim = { t: 0, g: carry, from: carry.position.clone(), rot: 0 };
    fx(160, 610, 0.23, 0.13, 'triangle');
    if (!manifest.includes(carry.code) || done.includes(carry.code))
      notify('Flytta ' + carry.code + ' till en annan ruta', 2.2);
    else notify(carry.code + ' till lastzonen', 1.45);
  } else {
    if (stack.length >= 3) {
      notify('Full stapel · Max 3');
      return;
    }
    let [x, z] = slots[target];
    anim = {
      t: 0,
      g: carry,
      from: carry.position.clone(),
      rot: carry.rotation.y,
      to: { x, y: stack.length * 1.86, z },
    };
    stack.push(carry);
    carry = null;
    fx(210, 60, 0.19, 0.16, 'triangle');
    notify('');
  }
  panel();
}
function cargo(dt) {
  if (anim) {
    let a = anim,
      u = Math.min(1, (a.t += dt) * 4),
      v = u * u * (3 - 2 * u),
      to = a.to || carryPos();
    for (let k of ['x', 'y', 'z']) a.g.position[k] = a.from[k] + (to[k] - a.from[k]) * v;
    a.g.position.y += Math.sin(u * PI) * 1.21;
    a.g.rotation.y = a.rot + ((((a.to ? 0 : p.r) - a.rot + PI * 5) % (2 * PI)) - PI) * v;
    if (u >= 1) anim = null;
  } else if (carry) {
    let { x, y, z } = carryPos();
    carry.position.set(x, y, z);
    carry.rotation.y = p.r;
  }
}
const pressed = (...a) => a.some((k) => keys.has(k));
function drive(dt) {
  let x = Number(pressed('KeyD', 'ArrowRight')) - Number(pressed('KeyA', 'ArrowLeft')) + stick.x,
    z = Number(pressed('KeyS', 'ArrowDown')) - Number(pressed('KeyW', 'ArrowUp')) + stick.z;
  if (stun > 0) {
    stun -= dt;
    x = z = 0;
  }
  const length = Math.hypot(x, z),
    boost = pressed('ShiftLeft', 'ShiftRight'),
    speed = (carry ? 6.6 : 8.2) * (boost ? 1.54 : 1);
  if (length > 0.06) {
    started = true;
    let r = Math.atan2(-x, -z),
      diff = Math.atan2(Math.sin(r - p.r), Math.cos(r - p.r));
    p.r += clamp(diff, -9.6 * dt, 9.6 * dt);
    p.r = Math.atan2(Math.sin(p.r), Math.cos(p.r));
  }
  let ease = 1 - Math.exp(-dt * (length ? 8.7 : 12));
  p.dx += ((x * speed) / Math.max(1, length) - p.dx) * ease;
  p.dz += ((z * speed) / Math.max(1, length) - p.dz) * ease;
  for (let [k, d, v, low, hi] of [
    ['x', 'dx', 'z', -10.83, 8.29],
    ['z', 'dz', 'x', -8.28, 9.73],
  ]) {
    let next = clamp(p[k] + p[d] * dt, low, hi);
    slots.forEach(([x, z], i) => {
      if (!stacks[i].length) return;
      const center = k === 'x' ? x : z,
        other = k === 'x' ? z : x,
        range = k === 'x' ? 2.63 : 1.77,
        side = k === 'x' ? 1.77 : 2.63;
      if (Math.abs(p[v] - other) < side - 0.0001 && Math.abs(next - center) < range) {
        const dir = Math.sign(p[k] - center) || 1;
        next = center + range * dir;
        p[d] = 0;
      }
    });
    p[k] = clamp(next, low, hi);
  }
  if (gain) {
    motor.frequency.value = 50 + Math.hypot(p.dx, p.dz) * 6;
    gain.gain.value = sound && started ? 0.009 + 0.004 * Math.hypot(p.dx, p.dz) : 0;
  }
}
function trucks(dt) {
  if (!started) return;
  let prev = traffic;
  traffic -= dt;
  if (traffic <= 2.4 && prev > 2.4) {
    notify('Se upp! Lastbil på väg från vänster', 2.25);
    fx(259, 245, 0.47, 0.13, 'triangle');
  }
  if (traffic <= 0) {
    van.visible = true;
    const dist = -traffic * 5 - 17,
      r = 2.55,
      turn = clamp((dist - 5.3) / r, 0, PI / 2);
    const x = Math.min(dist, 5.3) + r * Math.sin(turn),
      z = 1.05 + r * (1 - Math.cos(turn)) + Math.max(0, dist - 5.3 - (r * PI) / 2);
    van.rotation.y = -PI / 2 - turn;
    van.position.set(x, 0, z);
    if (
      Math.abs(p.x - x) < 2.8 - Math.sin(turn) &&
      Math.abs(p.z - z) < 1.76 + Math.sin(turn) &&
      stun <= 0 &&
      van.userData.hit !== true
    ) {
      van.userData.hit = true;
      stun = 0.48;
      time -= 4;
      notify('Krock! −4 s');
      fx(175, 32, 0.34, 0.21, 'sawtooth');
    }
    if (z > 18) {
      van.visible = false;
      traffic = 24 - stage * 6;
      van.userData.hit = false;
    }
  }
}
function update(dt) {
  sim += dt;
  if (toastTime > 0 && (toastTime -= dt) <= 0) notify('', 0);
  drive(dt);
  cargo(dt);
  trucks(dt);
  unloadAnimation(dt);
  if (started) {
    elapsed += dt;
    time -= dt;
    if (time <= 0) {
      time = 0;
      finish(false);
    }
  }
  stats();
  truck.position.set(p.x, 0, p.z);
  truck.rotation.y = p.r;
  exhaust(dt, pressed('ShiftLeft', 'ShiftRight') && Math.hypot(p.dx, p.dz) > 7);
  truck.rotation.z = stun > 0 ? 0.11 * Math.sin(sim * 64) : 0;
  select();
  const near = started && target >= 0 && !anim;
  highlight(near ? target : -1, 0);
  const m = $('#marker'),
    h = $('#hint');
  m.hidden = !!(near || drop || carry || anim);
  const [x, y] = screen(p.x, 2.52, p.z - 1.16);
  m.style.left = x + 'px';
  m.style.top = y + 'px';
  const text = anim
    ? ''
    : drop
      ? 'Lasta ' + carry.code
      : near
        ? carry
          ? 'Släpp här'
          : 'Lyft ' + stacks[target].at(-1).code
        : '';
  if (h.textContent !== text) h.textContent = text;
  if (text) {
    const [hx, hy] = screen(p.x, 3.8, p.z - 1.12);
    h.style.left = hx + 'px';
    h.style.top = Math.max(54, hy) + 'px';
  }
}
function pause() {
  if (mode === 'run') dialog('pause');
  else if (mode === 'pause' || mode === 'help') resume();
}
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.code;
  if (k === 'Escape' || k === 'KeyP') {
    if (!e.repeat) pause();
    return;
  }
  if (mode !== 'run') return;
  if (
    [
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyW',
      'KeyS',
      'KeyA',
      'KeyD',
      'ShiftLeft',
      'ShiftRight',
    ].includes(k)
  ) {
    e.preventDefault();
    if (e.repeat) return;
    audioOn();
    keys.add(k);
    if (k === 'Space') action();
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
function blur() {
  clearKeys();
  if (mode === 'run' && started) dialog('pause');
}
addEventListener('blur', blur);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) blur();
});
const pad = $('#pad');
function joystick(e) {
  if (!pad.hasPointerCapture(e.pointerId)) return;
  let b = pad.getBoundingClientRect(),
    x = e.clientX - b.x - b.width / 2,
    z = e.clientY - b.y - b.height / 2,
    r = Math.max(b.width * 0.31, Math.hypot(x, z));
  stick.x = x / r;
  stick.z = z / r;
  $('#pad span').style.transform =
    'translate(' + stick.x * b.width * 0.31 + 'px,' + stick.z * b.height * 0.31 + 'px)';
}
pad.onpointerdown = (e) => {
  audioOn();
  pad.setPointerCapture(e.pointerId);
  joystick(e);
};
pad.onpointermove = joystick;
pad.onlostpointercapture = () => {
  stick.x = stick.z = 0;
  $('#pad span').style.transform = 'none';
};
$('#action').onpointerdown = action;
$('#boost').onpointerdown = (e) => {
  e.currentTarget.setPointerCapture(e.pointerId);
  keys.add('ShiftLeft');
};
$('#boost').onlostpointercapture = () => keys.delete('ShiftLeft');
reset();
let prev = performance.now();
function frame(now) {
  let dt = Math.min(0.25, (now - prev) / 1000);
  prev = now;
  if (mode === 'run') {
    while (dt > 0 && mode === 'run') {
      let d = Math.min(dt, 1 / 60);
      update(d);
      dt -= d;
    }
  }
  if (mode === 'loadingShip') unloadAnimation(dt);
  draw(sim, carry);
  requestAnimationFrame(frame);
}
frame(prev + 1);
$('#loading').hidden = true;

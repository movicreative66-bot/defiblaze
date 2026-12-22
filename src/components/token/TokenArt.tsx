"use client";

import { useEffect, useRef } from "react";

/**
 * Decorative hero art: the token logo inside a glowing halo, with spheres orbiting around it.
 *
 * Motion design:
 * - Idle: the spheres orbit slowly and bob; the art leans a little towards the pointer.
 * - Hover: the ring gets a spring-driven half-turn kick, then each sphere ignites in sequence
 *   (flash, shockwave ring, sparks, squash-and-stretch pop) and burns with a particle flame
 *   rendered on a canvas (additive blending, rising embers).
 * - Leave: everything plays backwards: the ring springs back, the flames shrink in reverse
 *   order and each sphere lets out a puff of smoke as it cools down.
 *
 * Everything runs on one requestAnimationFrame loop that only ticks while the art is on screen.
 * With prefers-reduced-motion the idle orbit and bobbing stop; the hover effect is user-initiated
 * and short, so it still plays. Hidden from assistive tech.
 */

interface OrbSpec {
  angle: number; // degrees, 0 = right, clockwise
  size: number; // px
}

/** Sphere layout; their colors come from the token (`orbs` prop). */
const ORBS: OrbSpec[] = [
  { angle: -128, size: 34 },
  { angle: -52, size: 22 },
  { angle: 22, size: 40 },
  { angle: 108, size: 20 },
  { angle: 168, size: 16 },
];
const DEFAULT_ORB: [string, string] = ["#ffffff", "#c04cf0"];

const ORBIT_RADIUS = 0.44; // fraction of the art box
const PAD = 70; // canvas bleed around the art box, so flames can rise past its edge
const IDLE_SPEED = 360 / 32; // deg/s
const SPIN_KICK = 100; // deg added to the orbit on hover (and taken back on leave)
const IGNITE_DELAY = 0.14; // s before the first sphere lights up
const IGNITE_STAGGER = 0.085; // s between spheres
const COOL_STAGGER = 0.07; // s between spheres when cooling down (reverse order)

type RGB = readonly [number, number, number];

export type FirePalette = "fire" | "mint" | "green" | "ice" | "gold" | "cake" | "link" | "sol" | "jup" | "aster" | "sky" | "syrup";

interface FireColors {
  /** Flame colour ramp, from the hot core to the cooling tip. */
  ramp: RGB[];
  ember: RGB;
  smoke: RGB;
  spark: string;
  ring: string;
}

const FIRE: Record<FirePalette, FireColors> = {
  fire: {
    ramp: [
      [255, 248, 222],
      [255, 206, 92],
      [255, 128, 48],
      [255, 61, 110],
      [140, 40, 150],
    ],
    ember: [255, 214, 120],
    smoke: [150, 132, 196],
    spark: "rgb(255,226,150)",
    ring: "rgb(255,200,110)",
  },
  // Hyperliquid mint: white-hot core cooling to teal.
  mint: {
    ramp: [
      [244, 255, 251],
      [184, 255, 240],
      [80, 210, 193],
      [31, 158, 138],
      [12, 74, 66],
    ],
    ember: [200, 255, 242],
    smoke: [110, 150, 142],
    spark: "rgb(214,255,246)",
    ring: "rgb(151,252,228)",
  },
  // Sky: white core through cyan and violet to deep indigo.
  sky: {
    ramp: [
      [245, 250, 255],
      [120, 220, 255],
      [27, 201, 255],
      [123, 92, 255],
      [30, 20, 90],
    ],
    ember: [190, 225, 255],
    smoke: [120, 125, 170],
    spark: "rgb(230,215,255)",
    ring: "rgb(27,201,255)",
  },
  // Maple SYRUP: white core through honey and maple orange to deep amber.
  syrup: {
    ramp: [
      [255, 250, 242],
      [255, 210, 138],
      [255, 122, 47],
      [200, 70, 20],
      [70, 24, 8],
    ],
    ember: [255, 200, 150],
    smoke: [150, 120, 100],
    spark: "rgb(255,230,200)",
    ring: "rgb(255,122,47)",
  },
  // Aster: white core through cream and peach to burnt orange.
  aster: {
    ramp: [
      [255, 250, 240],
      [255, 224, 189],
      [242, 183, 126],
      [201, 120, 58],
      [70, 32, 10],
    ],
    ember: [255, 214, 170],
    smoke: [150, 130, 110],
    spark: "rgb(255,236,210)",
    ring: "rgb(242,183,126)",
  },
  // Jupiter: white core through lime and teal to deep blue.
  jup: {
    ramp: [
      [245, 255, 235],
      [199, 242, 132],
      [60, 207, 209],
      [0, 150, 210],
      [10, 50, 80],
    ],
    ember: [200, 245, 170],
    smoke: [100, 140, 150],
    spark: "rgb(225,255,200)",
    ring: "rgb(60,207,209)",
  },
  // Solana: white core through green and purple to deep violet.
  sol: {
    ramp: [
      [240, 255, 248],
      [20, 241, 149],
      [0, 194, 255],
      [153, 69, 255],
      [50, 20, 110],
    ],
    ember: [140, 255, 205],
    smoke: [120, 100, 170],
    spark: "rgb(200,255,230)",
    ring: "rgb(153,69,255)",
  },
  // Chainlink: white core through bright blue to deep navy.
  link: {
    ramp: [
      [245, 248, 255],
      [170, 195, 255],
      [90, 130, 240],
      [55, 91, 210],
      [22, 34, 95],
    ],
    ember: [160, 190, 255],
    smoke: [110, 120, 170],
    spark: "rgb(205,220,255)",
    ring: "rgb(90,130,240)",
  },
  // PancakeSwap: white-hot core through turquoise to deep violet.
  cake: {
    ramp: [
      [245, 255, 255],
      [160, 245, 250],
      [31, 199, 212],
      [118, 69, 217],
      [45, 25, 85],
    ],
    ember: [140, 235, 245],
    smoke: [120, 110, 160],
    spark: "rgb(200,250,255)",
    ring: "rgb(31,199,212)",
  },
  // BNB gold: white-hot core cooling to deep amber.
  gold: {
    ramp: [
      [255, 252, 235],
      [255, 230, 140],
      [240, 185, 11],
      [200, 130, 5],
      [80, 55, 5],
    ],
    ember: [255, 214, 90],
    smoke: [140, 125, 90],
    spark: "rgb(255,235,160)",
    ring: "rgb(240,185,11)",
  },
  // Ethereum periwinkle: white-hot core cooling to deep indigo.
  ice: {
    ramp: [
      [248, 249, 255],
      [210, 216, 255],
      [138, 146, 216],
      [98, 126, 234],
      [40, 44, 90],
    ],
    ember: [214, 220, 255],
    smoke: [120, 125, 160],
    spark: "rgb(225,230,255)",
    ring: "rgb(138,146,216)",
  },
  // Pump.fun green: white-hot core cooling to deep green.
  green: {
    ramp: [
      [246, 255, 249],
      [200, 255, 220],
      [102, 255, 153],
      [34, 197, 94],
      [16, 80, 40],
    ],
    ember: [210, 255, 225],
    smoke: [110, 140, 120],
    spark: "rgb(220,255,232)",
    ring: "rgb(102,255,153)",
  },
};

interface Spring {
  x: number;
  v: number;
  t: number;
}

/** Damped spring step (semi-implicit Euler). k = stiffness, z = damping ratio. */
function stepSpring(s: Spring, k: number, z: number, dt: number) {
  const c = 2 * Math.sqrt(k) * z;
  s.v += (-k * (s.x - s.t) - c * s.v) * dt;
  s.x += s.v * dt;
}
const settled = (s: Spring) => Math.abs(s.x - s.t) < 1e-3 && Math.abs(s.v) < 1e-3;

type Kind = "flame" | "ember" | "spark" | "smoke" | "ring" | "flash";

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  x0: number; // flame axis the particle is pulled towards
  r: number;
  age: number;
  life: number;
  seed: number;
}

interface OrbState {
  heat: Spring; // 0 = cold sphere, 1 = burning
  scale: Spring;
  pendingTarget: number;
  pendingAt: number;
  emitAcc: number;
  emberAcc: number;
  lit: boolean; // ignition burst already played for this hover
  cx: number;
  cy: number;
  px: number; // centre on the previous frame, to spread emission along the path
  py: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Soft round sprite in one colour, pre-rendered once and drawn many times. */
function makeSprite([r, g, b]: RGB): HTMLCanvasElement {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(0.3, `rgba(${r},${g},${b},0.6)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return c;
}

/** Dark or white text, whichever reads better on a hex background. */
function readableOn(hex: string): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#03201b" : "#ffffff";
}

function initialTransform(o: OrbSpec) {
  const rad = (o.angle * Math.PI) / 180;
  const x = (ORBIT_RADIUS * 100 * Math.cos(rad)).toFixed(3);
  const y = (ORBIT_RADIUS * 100 * Math.sin(rad)).toFixed(3);
  return `translate(-50%, -50%) translate(${x}cqw, ${y}cqw)`;
}

export function TokenArt({
  logo,
  symbol,
  color,
  orbs: orbColors = [],
  fire = "fire",
}: {
  logo?: string;
  symbol: string;
  color: string;
  /** [highlight, base] gradient of each sphere. */
  orbs?: [string, string][];
  fire?: FirePalette;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const hotRef = useRef<HTMLDivElement>(null);
  const orbRefs = useRef<(HTMLDivElement | null)[]>([]);
  const heatRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!root || !canvas || !ctx) return;

    const palette = FIRE[fire];
    const flameSprites = palette.ramp.map(makeSprite);
    const emberSprite = makeSprite(palette.ember);
    const smokeSprite = makeSprite(palette.smoke);

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motionQuery.matches;

    let width = root.clientWidth;
    let dpr = 1;
    const resize = () => {
      width = root.clientWidth;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round((width + PAD * 2) * dpr);
      canvas.height = Math.round((width + PAD * 2) * dpr);
    };
    resize();

    const orbs: OrbState[] = ORBS.map(() => ({
      heat: { x: 0, v: 0, t: 0 },
      scale: { x: 1, v: 0, t: 1 },
      pendingTarget: 0,
      pendingAt: 0,
      emitAcc: 0,
      emberAcc: 0,
      lit: false,
      cx: 0,
      cy: 0,
      px: Number.NaN,
      py: Number.NaN,
    }));
    const spin: Spring = { x: 0, v: 0, t: 0 };
    const logoScale: Spring = { x: 1, v: 0, t: 1 };
    const lean = { x: 0, y: 0, tx: 0, ty: 0 };
    const particles: Particle[] = [];
    let idleAngle = 0;
    let clock = 0;
    let hovering = false;

    const spawn = (p: Omit<Particle, "age" | "seed">) => {
      if (particles.length < 900) particles.push({ ...p, age: 0, seed: Math.random() * 100 });
    };

    const ignite = (o: OrbState, r: number) => {
      spawn({ kind: "flash", x: o.cx, y: o.cy, vx: 0, vy: 0, x0: o.cx, r: r * 3.4, life: 0.32 });
      spawn({ kind: "ring", x: o.cx, y: o.cy, vx: 0, vy: 0, x0: o.cx, r, life: 0.55 });
      const n = 9 + Math.round(r / 4);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + rand(-0.2, 0.2);
        const speed = rand(120, 230);
        spawn({ kind: "spark", x: o.cx, y: o.cy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, x0: o.cx, r: rand(1, 1.8), life: rand(0.35, 0.6) });
      }
      o.scale.v += 7; // pop
    };

    const douse = (o: OrbState, r: number) => {
      for (let k = 0; k < 6; k++) {
        spawn({ kind: "smoke", x: o.cx + rand(-r, r) * 0.4, y: o.cy - r * 0.3, vx: rand(-12, 12), vy: rand(-38, -20), x0: o.cx, r: r * rand(0.5, 0.8), life: rand(0.9, 1.4) });
      }
      o.scale.v -= 4; // slight inward squash as it cools
    };

    const setHover = (on: boolean) => {
      if (on === hovering) return;
      hovering = on;
      spin.t += on ? SPIN_KICK : -SPIN_KICK;
      logoScale.t = on ? 1.07 : 1;
      logoScale.v += on ? 1.2 : -0.6;
      const n = orbs.length;
      orbs.forEach((o, i) => {
        o.pendingTarget = on ? 1 : 0;
        o.pendingAt = clock + (on ? IGNITE_DELAY + i * IGNITE_STAGGER : (n - 1 - i) * COOL_STAGGER);
      });
      wake();
    };

    // --- Frame loop -----------------------------------------------------------------------
    let raf = 0;
    let last = 0;
    let inView = true;

    const busy = () =>
      hovering ||
      particles.length > 0 ||
      !settled(spin) ||
      !settled(logoScale) ||
      Math.abs(lean.x - lean.tx) > 1e-3 ||
      Math.abs(lean.y - lean.ty) > 1e-3 ||
      orbs.some((o) => !settled(o.heat) || !settled(o.scale) || o.pendingTarget !== o.heat.t);

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min((now - (last || now)) / 1000, 1 / 30);
      last = now;
      clock += dt;
      if (!reduced) idleAngle += IDLE_SPEED * dt;

      // Springs (two substeps keep the stiff ones stable).
      for (let s = 0; s < 2; s++) {
        const h = dt / 2;
        stepSpring(spin, 26, 0.62, h);
        stepSpring(logoScale, 180, 0.45, h);
        for (const o of orbs) {
          stepSpring(o.heat, 70, 1, h);
          stepSpring(o.scale, 320, 0.32, h);
        }
      }
      const ease = 1 - Math.exp(-dt * 7);
      lean.x += (lean.tx - lean.x) * ease;
      lean.y += (lean.ty - lean.y) * ease;

      // Layout.
      const half = width / 2;
      const radius = width * ORBIT_RADIUS;
      const ringAngle = idleAngle + spin.x;
      // Speed of the ring (deg/s) stretches the spheres along their path while it spins.
      const ringSpeed = (reduced ? 0 : IDLE_SPEED) + spin.v;

      ORBS.forEach((spec, i) => {
        const o = orbs[i];
        const el = orbRefs.current[i];
        if (!o) return;
        if (clock >= o.pendingAt && o.heat.t !== o.pendingTarget) o.heat.t = o.pendingTarget;

        const a = ((spec.angle + ringAngle) * Math.PI) / 180;
        const bob = reduced ? 0 : Math.sin(clock * 1.05 + i * 1.3) * 5;
        // Depth parallax: spheres sit "in front" of the logo, so they drift opposite to the lean.
        const x = Math.cos(a) * radius - lean.x * 7;
        const y = Math.sin(a) * radius + bob - lean.y * 7;
        o.px = Number.isNaN(o.px) ? PAD + half + x : o.cx;
        o.py = Number.isNaN(o.py) ? PAD + half + y : o.cy;
        o.cx = PAD + half + x;
        o.cy = PAD + half + y;
        // Sphere velocity: flames partly inherit it, so they trail behind like a comet tail.
        const ovx = dt > 0 ? (o.cx - o.px) / dt : 0;
        const ovy = dt > 0 ? (o.cy - o.py) / dt : 0;

        const r = spec.size / 2;
        const heat = Math.max(0, Math.min(1, o.heat.x));
        if (o.heat.t === 1 && !o.lit && heat > 0.12) {
          o.lit = true;
          ignite(o, r);
        } else if (o.heat.t === 0 && o.lit && heat < 0.45) {
          o.lit = false;
          douse(o, r);
        }

        if (el) {
          const stretch = Math.min(Math.abs(ringSpeed) / 900, 0.22);
          const tangent = a * (180 / Math.PI) + 90;
          const s = o.scale.x;
          el.style.transform =
            `translate(-50%, -50%) translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) ` +
            `rotate(${tangent.toFixed(2)}deg) scale(${(s * (1 + stretch)).toFixed(4)}, ${(s * (1 - stretch * 0.6)).toFixed(4)}) rotate(${(-tangent).toFixed(2)}deg)`;
        }
        const heatEl = heatRefs.current[i];
        if (heatEl) heatEl.style.opacity = heat.toFixed(3);

        // Emit flame + embers while burning.
        if (heat > 0.02) {
          const sizeK = spec.size / 30;
          o.emitAcc += dt * 110 * heat * (0.55 + sizeK * 0.6);
          while (o.emitAcc >= 1) {
            o.emitAcc -= 1;
            const flameK = 0.35 + 0.65 * heat;
            const along = Math.random(); // spread over the distance travelled this frame
            const bx = o.px + (o.cx - o.px) * along;
            const by = o.py + (o.cy - o.py) * along;
            spawn({
              kind: "flame",
              x: bx + rand(-0.4, 0.4) * r,
              y: by - r * 0.25 + rand(-0.25, 0.25) * r,
              vx: rand(-10, 10) + ovx * 0.35,
              vy: -rand(40, 75) * (0.6 + sizeK * 0.5) * flameK + ovy * 0.35,
              x0: bx,
              r: r * rand(0.6, 0.9) * flameK,
              life: rand(0.5, 0.8) * (0.55 + 0.45 * heat),
            });
          }
          o.emberAcc += dt * 5 * heat;
          while (o.emberAcc >= 1) {
            o.emberAcc -= 1;
            spawn({ kind: "ember", x: o.cx + rand(-0.5, 0.5) * r, y: o.cy - r * 0.6, vx: rand(-20, 20) + ovx * 0.5, vy: -rand(45, 80) + ovy * 0.5, x0: o.cx, r: rand(0.9, 1.6), life: rand(0.8, 1.3) });
          }
        }
      });

      const logoEl = logoRef.current;
      if (logoEl) {
        logoEl.style.transform = `translate(${(lean.x * 6).toFixed(2)}px, ${(lean.y * 6).toFixed(2)}px) scale(${logoScale.x.toFixed(4)})`;
      }
      const heatAvg = orbs.reduce((sum, o) => sum + Math.max(0, Math.min(1, o.heat.x)), 0) / orbs.length;
      if (hotRef.current) hotRef.current.style.opacity = heatAvg.toFixed(3);

      // Particles.
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        if (!p) continue;
        p.age += dt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        switch (p.kind) {
          case "flame":
            // Buoyancy, a pull back towards the flame axis (tapers the tongue) and turbulence.
            p.vy -= 190 * dt;
            p.vx += (Math.sin(p.age * 11 + p.seed) * 55 + (p.x0 - p.x) * 11) * dt;
            p.vx *= 1 - 3.5 * dt;
            break;
          case "ember":
            p.vy -= 20 * dt;
            p.vx += Math.sin(p.age * 6 + p.seed) * 60 * dt;
            p.vx *= 1 - 1.5 * dt;
            break;
          case "spark":
            p.vx *= 1 - 5 * dt;
            p.vy = p.vy * (1 - 5 * dt) + 60 * dt;
            break;
          case "smoke":
            p.vx += Math.sin(p.age * 3 + p.seed) * 10 * dt;
            p.vy *= 1 - 0.6 * dt;
            break;
          default:
            break;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      draw(ctx);

      if (inView && !document.hidden && (!reduced || busy())) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    const draw = (c: CanvasRenderingContext2D) => {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, width + PAD * 2, width + PAD * 2);
      if (particles.length === 0 && orbs.every((o) => o.heat.x < 0.01)) return;

      // Smoke: normal blending, drawn under the fire.
      c.globalCompositeOperation = "source-over";
      for (const p of particles) {
        if (p.kind !== "smoke") continue;
        const t = p.age / p.life;
        const size = p.r * (1 + t * 1.8) * 2;
        c.globalAlpha = 0.22 * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.05)) * (1 - t);
        c.drawImage(smokeSprite, p.x - size / 2, p.y - size / 2, size, size);
      }

      c.globalCompositeOperation = "lighter";
      // Ember glow around each burning sphere.
      ORBS.forEach((spec, i) => {
        const o = orbs[i];
        const sprite = flameSprites[2];
        if (!o || !sprite) return;
        const heat = Math.max(0, Math.min(1, o.heat.x));
        if (heat < 0.01) return;
        const size = spec.size * (2.6 + Math.sin(clock * 9 + i) * 0.12);
        c.globalAlpha = 0.5 * heat;
        c.drawImage(sprite, o.cx - size / 2, o.cy - size / 2, size, size);
      });

      for (const p of particles) {
        const t = p.age / p.life;
        switch (p.kind) {
          case "flame": {
            // Cross-fade along the colour ramp as the particle cools.
            const f = Math.min(t * 1.15, 0.999) * (flameSprites.length - 1);
            const k = Math.floor(f);
            const mix = f - k;
            const alpha = Math.min(1, t * 8) * Math.pow(1 - t, 1.3) * 0.85;
            const size = p.r * (1 - t * 0.8) * 2.1;
            const a = flameSprites[k];
            const b = flameSprites[k + 1];
            if (a) {
              c.globalAlpha = alpha * (1 - mix);
              c.drawImage(a, p.x - size / 2, p.y - size / 2, size, size);
            }
            if (b) {
              c.globalAlpha = alpha * mix;
              c.drawImage(b, p.x - size / 2, p.y - size / 2, size, size);
            }
            break;
          }
          case "ember": {
            const size = p.r * 4;
            c.globalAlpha = (1 - t) * (0.6 + 0.4 * Math.sin(p.age * 30 + p.seed));
            c.drawImage(emberSprite, p.x - size / 2, p.y - size / 2, size, size);
            break;
          }
          case "spark": {
            // Streak along the velocity: reads as motion blur.
            c.globalAlpha = Math.pow(1 - t, 1.5);
            c.strokeStyle = palette.spark;
            c.lineWidth = p.r;
            c.lineCap = "round";
            c.beginPath();
            c.moveTo(p.x, p.y);
            c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
            c.stroke();
            break;
          }
          case "ring": {
            const e = 1 - Math.pow(1 - t, 3); // ease-out cubic
            c.globalAlpha = Math.pow(1 - t, 1.6) * 0.75;
            c.strokeStyle = palette.ring;
            c.lineWidth = 2 * (1 - t) + 0.3;
            c.beginPath();
            c.arc(p.x, p.y, p.r * (1 + e * 0.95), 0, Math.PI * 2);
            c.stroke();
            break;
          }
          case "flash": {
            const sprite = flameSprites[0];
            if (!sprite) break;
            const size = p.r * (0.6 + 0.4 * t) * 2;
            c.globalAlpha = Math.pow(1 - t, 2);
            c.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
            break;
          }
          default:
            break;
        }
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    };

    function wake() {
      if (!raf && inView && !document.hidden) raf = requestAnimationFrame(frame);
    }

    // --- Inputs ---------------------------------------------------------------------------
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType === "mouse") setHover(true);
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      lean.tx = 0;
      lean.ty = 0;
      setHover(false);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = root.getBoundingClientRect();
      lean.tx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
      lean.ty = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
      wake();
    };
    // Touch / pen: a tap toggles the fire.
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") setHover(!hovering);
    };

    root.addEventListener("pointerenter", onEnter);
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerdown", onDown);

    const ro = new ResizeObserver(() => {
      resize();
      wake();
    });
    ro.observe(root);

    const io = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true;
      if (inView) wake();
    });
    io.observe(root);

    const onVisibility = () => {
      if (!document.hidden) wake();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onMotionChange = () => {
      reduced = motionQuery.matches;
      wake();
    };
    motionQuery.addEventListener("change", onMotionChange);

    wake();

    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener("pointerenter", onEnter);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerdown", onDown);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, [fire]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="token-art relative mx-auto size-[220px] shrink-0 touch-manipulation select-none sm:size-[250px]"
      style={{ containerType: "inline-size" }}
    >
      {/* Outer glow, plus a warm version that fades in with the fire. */}
      <div className="art-glow absolute inset-0 rounded-full blur-2xl" />
      <div ref={hotRef} className="art-hot absolute inset-0" style={{ opacity: 0 }}>
        <div className="art-glow-hot absolute inset-0 rounded-full blur-2xl" />
        <div className="art-halo-hot absolute inset-[22px] rounded-full" />
      </div>
      {/* Halo ring */}
      <div className="art-halo absolute inset-[22px] rounded-full" />
      {/* Logo disc */}
      <div ref={logoRef} className="art-logo absolute inset-[52px] flex items-center justify-center rounded-full will-change-transform sm:inset-[58px]">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" draggable={false} className="size-full rounded-full" />
        ) : (
          <span
            className="flex size-full items-center justify-center rounded-full text-[28px] font-extrabold tracking-tight"
            style={{ background: `radial-gradient(circle at 35% 30%, #ffffff 0%, ${color} 70%)`, color: readableOn(color) }}
          >
            {symbol}
          </span>
        )}
      </div>

      {/* Orbiting spheres; their positions are driven by the frame loop. */}
      {ORBS.map((o, i) => {
        const [from, to] = orbColors[i] ?? DEFAULT_ORB;
        return (
        <div
          key={i}
          ref={(el) => {
            orbRefs.current[i] = el;
          }}
          className="absolute left-1/2 top-1/2 will-change-transform"
          style={{ width: o.size, height: o.size, transform: initialTransform(o) }}
        >
          <span
            className="absolute inset-0 rounded-full"
            style={{
              background: `radial-gradient(circle at 32% 28%, #ffffff 0%, ${from} 28%, ${to} 100%)`,
              boxShadow: `0 8px 24px -6px ${to}`,
            }}
          />
          <span
            ref={(el) => {
              heatRefs.current[i] = el;
            }}
            className="art-heat absolute inset-0 rounded-full"
            style={{ opacity: 0 }}
          />
        </div>
        );
      })}

      {/* Fire, sparks and smoke. Bleeds past the box so flames can rise above it. */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute"
        style={{ left: -PAD, top: -PAD, width: `calc(100% + ${PAD * 2}px)`, height: `calc(100% + ${PAD * 2}px)` }}
      />
    </div>
  );
}

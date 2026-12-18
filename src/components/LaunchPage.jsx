import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

// Configurable destination URL after the launch power-up sequence completes
const TARGET_URL = 'https://srishti27.in';
const ACCENT_HEX = '#228dff';
const ACCENT_GLOW_HEX = '#56c2ff';
const HOLD_BEFORE_BLOOM_MS = 640;
const REDIRECT_AFTER_CLICK_MS = 1080;

function createRoundedSquareShape(size, radius) {
  const half = size / 2;
  const r = Math.min(radius, half - 0.01);
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);
  return shape;
}

/**
 * Generates a sculpted tapered keycap (OEM/SA hybrid profile) with a subtle dish
 * on the top face and clean planar top UVs for the backlit LAUNCH legend.
 */
function buildSculptedKeycapGeometry({
  bottomWidth = 1.68,
  topWidth = 1.24,
  height = 0.64,
  bottomRadius = 0.16,
  topRadius = 0.14,
  radialSegments = 48,
  heightSegments = 18
} = {}) {
  const ringCount = heightSegments + 1;
  const vertPerRing = radialSegments + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  const roundedRectPoint = (angle, halfSize, rad) => {
    const inner = Math.max(0.01, halfSize - rad);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // Superellipse-blended rounded rectangle perimeter for smooth bevel shading
    const ax = Math.abs(cos);
    const az = Math.abs(sin);
    const sx = cos >= 0 ? 1 : -1;
    const sz = sin >= 0 ? 1 : -1;
    const scale = 1 / Math.max(ax, az, 1e-6);
    const px = cos * scale * halfSize;
    const pz = sin * scale * halfSize;
    const cx = Math.max(-inner, Math.min(inner, px));
    const cz = Math.max(-inner, Math.min(inner, pz));
    const dx = px - cx;
    const dz = pz - cz;
    const len = Math.hypot(dx, dz);
    if (len > 1e-5) {
      return [cx + (dx / len) * rad, cz + (dz / len) * rad];
    }
    return [sx * Math.min(Math.abs(px), halfSize), sz * Math.min(Math.abs(pz), halfSize)];
  };

  for (let iy = 0; iy < ringCount; iy++) {
    const t = iy / heightSegments;
    // Slight concave side profile + crisp shoulder near the top
    const eased = Math.pow(t, 0.92);
    const halfW = THREE.MathUtils.lerp(bottomWidth / 2, topWidth / 2, eased);
    const rad = THREE.MathUtils.lerp(bottomRadius, topRadius, eased);
    const y = t * height;

    for (let ix = 0; ix < vertPerRing; ix++) {
      const u = ix / radialSegments;
      const angle = u * Math.PI * 2;
      const [x, z] = roundedRectPoint(angle, halfW, rad);
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  for (let iy = 0; iy < heightSegments; iy++) {
    for (let ix = 0; ix < radialSegments; ix++) {
      const a = iy * vertPerRing + ix;
      const b = a + vertPerRing;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c);
      indices.push(c, b, d);
    }
  }

  const sideGeometry = new THREE.BufferGeometry();
  sideGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  sideGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  sideGeometry.setIndex(indices);
  sideGeometry.computeVertexNormals();

  // Watertight sculpted top face using concentric rings matching sideGeometry perimeter
  const radialRings = 14;
  const halfTop = topWidth / 2;
  const topPositions = [];
  const topUvs = [];
  const topIndices = [];

  for (let ir = 0; ir <= radialRings; ir++) {
    const r = ir / radialRings;
    // Gentle spherical dish in center tapering smoothly to 0 at perimeter r = 1
    const dish = -0.024 * (1 - r * r) * (1 - r * r);
    for (let ix = 0; ix < vertPerRing; ix++) {
      const u = ix / radialSegments;
      const angle = u * Math.PI * 2;
      const [px, pz] = roundedRectPoint(angle, halfTop, topRadius);
      const x = px * r;
      const z = pz * r;
      topPositions.push(x, height + dish, z);
      topUvs.push(x / topWidth + 0.5, 1 - (z / topWidth + 0.5));
    }
  }

  for (let ir = 0; ir < radialRings; ir++) {
    for (let ix = 0; ix < radialSegments; ix++) {
      const a = ir * vertPerRing + ix;
      const b = a + vertPerRing;
      const c = a + 1;
      const d = b + 1;
      // Upward (+Y) winding
      topIndices.push(a, c, b);
      topIndices.push(c, d, b);
    }
  }

  const topGeometry = new THREE.BufferGeometry();
  topGeometry.setAttribute('position', new THREE.Float32BufferAttribute(topPositions, 3));
  topGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(topUvs, 2));
  topGeometry.setIndex(topIndices);
  topGeometry.computeVertexNormals();

  return { sideGeometry, topGeometry };
}

function createKeycapTopTextures() {
  const size = 1024;
  // Base PBT matte texture
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  cCtx.fillStyle = '#0c0e13';
  cCtx.fillRect(0, 0, size, size);

  // Subtle matte PBT grain
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 10 + Math.floor(Math.random() * 14);
    cCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    cCtx.fillRect(x, y, 2, 2);
  }

  // Subtle center backlit falloff on matte cap
  const underShade = cCtx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, 420);
  underShade.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
  underShade.addColorStop(0.55, 'rgba(18, 32, 56, 0.05)');
  underShade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  cCtx.fillStyle = underShade;
  cCtx.fillRect(0, 0, size, size);

  // Crisp double-shot legend
  const fontSpec = '700 84px "Space Grotesk", "Montserrat", system-ui, -apple-system, sans-serif';
  cCtx.font = fontSpec;
  cCtx.textAlign = 'center';
  cCtx.textBaseline = 'middle';

  const drawSpacedText = (ctx, text, cx, cy, spacing) => {
    const chars = [...text];
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
    let cursor = cx - totalW / 2;
    chars.forEach((ch, idx) => {
      const w = widths[idx];
      ctx.fillText(ch, cursor + w / 2, cy);
      cursor += w + spacing;
    });
  };

  cCtx.fillStyle = '#c8ecff';
  drawSpacedText(cCtx, 'LAUNCH', size / 2, size / 2, 28);

  // Emissive map (pure black everywhere except glowing translucent legend + soft subsurface bleed)
  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const eCtx = emCanvas.getContext('2d');
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  eCtx.font = fontSpec;
  eCtx.textAlign = 'center';
  eCtx.textBaseline = 'middle';
  eCtx.shadowColor = '#38bdf8';
  eCtx.shadowBlur = 32;
  eCtx.fillStyle = '#8ad8ff';
  drawSpacedText(eCtx, 'LAUNCH', size / 2, size / 2, 28);

  eCtx.shadowBlur = 10;
  eCtx.fillStyle = '#e8f7ff';
  drawSpacedText(eCtx, 'LAUNCH', size / 2, size / 2, 28);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 8;

  return { map, emissiveMap };
}

function createRadialGlowTexture(innerRgba, midRgba) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.32, midRgba);
  g.addColorStop(0.7, 'rgba(10, 48, 120, 0.14)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x020305);

  const makePanel = (color, intensity, w, h, pos, rot) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    envScene.add(mesh);
  };

  // Cool overhead rim light card & sharp side accent strips for sleek product reflections
  makePanel('#b8d9ff', 2.4, 8, 5, [0, 7, -1], [Math.PI / 2, 0, 0]);
  makePanel('#60b5ff', 1.8, 6, 3, [-6, 4, 4], [0, Math.PI / 3, 0]);
  makePanel('#ffffff', 1.2, 5, 2.5, [6, 3.5, -3], [0, -Math.PI / 2.6, 0]);
  makePanel('#1d6bff', 1.6, 4, 4, [0, 2, 6], [0, Math.PI, 0]);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export default function LaunchPage() {
  const mountRef = useRef(null);
  const triggerRef = useRef(null);
  const resetRef = useRef(null);

  const [hovered, setHovered] = useState(false);
  const [pressedVisual, setPressedVisual] = useState(false);
  const [launchPhase, setLaunchPhase] = useState('idle'); // 'idle' | 'launching' | 'blooming'

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let audioCtx = null;
    let disposed = false;
    let bloomTimer = null;
    let redirectTimer = null;
    let currentPhase = 'idle';

    // Shared animated state between pointer/key inputs and RAF loop
    const state = {
      isPressed: false,
      isHovered: false,
      isLaunching: false,
      travel: 0, // 0 = rest, 1 = bottomed out
      targetTravel: 0,
      travelVel: 0,
      glowPower: 1.0,
      targetGlowPower: 1.0,
      shockwaveTime: -1,
      mouseX: 0,
      mouseY: 0,
      camPunch: 0,
      pressStartAt: 0
    };

    const playDownThock = () => {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        if (!audioCtx) audioCtx = new AudioContextClass();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;

        // Sharp mechanical housing stem impact
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1450, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.036);
        gain.gain.setValueAtTime(0.28, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.044);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.05);

        // Low tactile keycap thud
        const thud = audioCtx.createOscillator();
        const thudGain = audioCtx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(190, now);
        thud.frequency.exponentialRampToValueAtTime(58, now + 0.065);
        thudGain.gain.setValueAtTime(0.24, now);
        thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        thud.connect(thudGain);
        thudGain.connect(audioCtx.destination);
        thud.start(now);
        thud.stop(now + 0.08);
      } catch (_) {}
    };

    const playLaunchSwell = () => {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        if (!audioCtx) audioCtx = new AudioContextClass();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;

        // Release upstroke tick + deep stage sub-bass swell
        const up = audioCtx.createOscillator();
        const upGain = audioCtx.createGain();
        up.type = 'sine';
        up.frequency.setValueAtTime(620, now);
        up.frequency.exponentialRampToValueAtTime(280, now + 0.035);
        upGain.gain.setValueAtTime(0.14, now);
        upGain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
        up.connect(upGain);
        upGain.connect(audioCtx.destination);
        up.start(now);
        up.stop(now + 0.05);

        const sub = audioCtx.createOscillator();
        const subGain = audioCtx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(92, now + 0.01);
        sub.frequency.exponentialRampToValueAtTime(36, now + 0.95);
        subGain.gain.setValueAtTime(0.001, now);
        subGain.gain.linearRampToValueAtTime(0.45, now + 0.14);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
        sub.connect(subGain);
        subGain.connect(audioCtx.destination);
        sub.start(now);
        sub.stop(now + 1.08);

        const pad = audioCtx.createOscillator();
        const filter = audioCtx.createBiquadFilter();
        const padGain = audioCtx.createGain();
        pad.type = 'sawtooth';
        pad.frequency.setValueAtTime(110, now + 0.03);
        pad.frequency.exponentialRampToValueAtTime(220, now + 0.92);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(240, now + 0.03);
        filter.frequency.exponentialRampToValueAtTime(2100, now + 0.9);
        padGain.gain.setValueAtTime(0.001, now);
        padGain.gain.linearRampToValueAtTime(0.15, now + 0.34);
        padGain.gain.exponentialRampToValueAtTime(0.001, now + 1.04);
        pad.connect(filter);
        filter.connect(padGain);
        padGain.connect(audioCtx.destination);
        pad.start(now);
        pad.stop(now + 1.06);
      } catch (_) {}
    };

    // Scene, camera, renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.FogExp2(0x000000, 0.11);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 45);
    const baseCamPos = new THREE.Vector3(4.15, 3.6, 4.85);
    camera.position.copy(baseCamPos);
    camera.lookAt(0, 0.48, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const envTexture = createStudioEnvironment(renderer);
    scene.environment = envTexture;

    // Radial alpha mask so floor reflects glow beneath the switch and dissolves cleanly into pure #000000 void
    const floorAlphaCanvas = document.createElement('canvas');
    floorAlphaCanvas.width = 512;
    floorAlphaCanvas.height = 512;
    const fCtx = floorAlphaCanvas.getContext('2d');
    const fGrad = fCtx.createRadialGradient(256, 256, 30, 256, 256, 248);
    fGrad.addColorStop(0, '#ffffff');
    fGrad.addColorStop(0.42, '#999999');
    fGrad.addColorStop(0.75, '#222222');
    fGrad.addColorStop(1, '#000000');
    fCtx.fillStyle = fGrad;
    fCtx.fillRect(0, 0, 512, 512);
    const floorAlphaTex = new THREE.CanvasTexture(floorAlphaCanvas);

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x050810,
      roughness: 0.32,
      metalness: 0.45,
      transparent: true,
      alphaMap: floorAlphaTex
    });
    const floorGeo = new THREE.CircleGeometry(6.8, 72);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Radial floor glow pool under switch
    const poolTex = createRadialGlowTexture('rgba(56, 189, 248, 0.78)', 'rgba(20, 108, 255, 0.34)');
    const floorPoolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const floorPool = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), floorPoolMat);
    floorPool.rotation.x = -Math.PI / 2;
    floorPool.position.set(0.12, 0.004, 0.14);
    scene.add(floorPool);

    // Architectural concentric orbital rings & cardinal ticks surrounding the switch
    const surroundGroup = new THREE.Group();
    surroundGroup.position.y = 0.01;
    scene.add(surroundGroup);

    const ringSpecs = [
      { inner: 1.76, outer: 1.785, baseOpacity: 0.28, color: 0x56c2ff },
      { inner: 2.38, outer: 2.398, baseOpacity: 0.17, color: 0x38bdf8 },
      { inner: 3.12, outer: 3.136, baseOpacity: 0.1, color: 0x1d7bff }
    ];
    const orbitRingMats = ringSpecs.map((spec) => {
      const mat = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.baseOpacity,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(spec.inner, spec.outer, 96), mat);
      mesh.rotation.x = -Math.PI / 2;
      surroundGroup.add(mesh);
      return { mat, baseOpacity: spec.baseOpacity };
    });

    // Slowly rotating orbital scanner arcs around the switch
    const arcGroupA = new THREE.Group();
    const arcGroupB = new THREE.Group();
    surroundGroup.add(arcGroupA, arcGroupB);

    const arcMatA = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const arcMatB = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(
        new THREE.RingGeometry(2.05, 2.085, 40, 1, i * ((Math.PI * 2) / 3), Math.PI * 0.36),
        arcMatA
      );
      seg.rotation.x = -Math.PI / 2;
      arcGroupA.add(seg);
    }
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(
        new THREE.RingGeometry(2.74, 2.768, 32, 1, i * (Math.PI / 2) + 0.2, Math.PI * 0.18),
        arcMatB
      );
      seg.rotation.x = -Math.PI / 2;
      arcGroupB.add(seg);
    }

    // Fine cardinal crosshair ticks around outer ring
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((ang) => {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.24), tickMat);
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = -ang;
      tick.position.set(Math.sin(ang) * 3.12, 0.002, Math.cos(ang) * 3.12);
      surroundGroup.add(tick);
    });

    // Atmospheric drifting cyan micro-motes halo around the switch
    const moteCount = 110;
    const motePositions = new Float32Array(moteCount * 3);
    const moteMeta = [];
    for (let i = 0; i < moteCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.15 + Math.random() * 2.85;
      const y = 0.06 + Math.random() * 2.35;
      motePositions[i * 3] = Math.cos(angle) * radius;
      motePositions[i * 3 + 1] = y;
      motePositions[i * 3 + 2] = Math.sin(angle) * radius;
      moteMeta.push({
        angle,
        radius,
        y,
        speed: 0.12 + Math.random() * 0.22,
        orbitSpeed: (Math.random() - 0.5) * 0.18
      });
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteTex = createRadialGlowTexture('rgba(224, 247, 255, 1)', 'rgba(56, 189, 248, 0.75)');
    const moteMat = new THREE.PointsMaterial({
      size: 0.09,
      map: moteTex,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const motePoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motePoints);

    // Expanding ground shockwave ring on launch
    const ringGeo = new THREE.RingGeometry(0.95, 1.04, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x56c2ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const shockRing = new THREE.Mesh(ringGeo, ringMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.y = 0.015;
    scene.add(shockRing);

    // Studio key, focused spot, rim, and inner switch LED lights
    const ambientLight = new THREE.AmbientLight(0x060b14, 0.22);
    scene.add(ambientLight);

    const overheadSpot = new THREE.SpotLight(0xd0e9ff, 10.5, 14, Math.PI / 5.5, 0.92, 1.6);
    overheadSpot.position.set(-2.4, 5.8, -1.8);
    overheadSpot.castShadow = true;
    overheadSpot.shadow.mapSize.set(1024, 1024);
    scene.add(overheadSpot);

    const rimLightB = new THREE.DirectionalLight(0x3ea2ff, 0.65);
    rimLightB.position.set(4.5, 2.8, 3.2);
    scene.add(rimLightB);

    const switchCoreLight = new THREE.PointLight(0x1f9bff, 8.2, 7.0, 1.6);
    switchCoreLight.position.set(0, 0.62, 0);
    scene.add(switchCoreLight);

    const switchFloorLight = new THREE.PointLight(0x1478ff, 3.2, 6.2, 1.75);
    switchFloorLight.position.set(0.18, 0.36, 0.2);
    scene.add(switchFloorLight);

    // Root assembly for clickable mechanical switch + plate
    const switchAssembly = new THREE.Group();
    scene.add(switchAssembly);

    // 1. Square Machined Mounting Base Plate
    const plateShape = createRoundedSquareShape(2.14, 0.16);
    const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.032,
      bevelSegments: 4,
      curveSegments: 16
    });
    plateGeo.rotateX(Math.PI / 2);

    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x0f131a,
      roughness: 0.56,
      metalness: 0.36
    });
    const plateMesh = new THREE.Mesh(plateGeo, plateMat);
    plateMesh.position.y = 0.21;
    plateMesh.castShadow = true;
    plateMesh.receiveShadow = true;
    switchAssembly.add(plateMesh);

    // Recessed inner switch bezel collar
    const collarShape = createRoundedSquareShape(1.62, 0.08);
    const collarGeo = new THREE.ExtrudeGeometry(collarShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 3
    });
    collarGeo.rotateX(Math.PI / 2);
    const collarMesh = new THREE.Mesh(
      collarGeo,
      new THREE.MeshStandardMaterial({ color: 0x080a0f, roughness: 0.45, metalness: 0.5 })
    );
    collarMesh.position.y = 0.255;
    collarMesh.receiveShadow = true;
    switchAssembly.add(collarMesh);

    // 4 Corner Phillips Screws (gunmetal steel)
    const screwOffset = 0.89;
    const screwPositions = [
      [-screwOffset, 0.24, -screwOffset],
      [screwOffset, 0.24, -screwOffset],
      [-screwOffset, 0.24, screwOffset],
      [screwOffset, 0.24, screwOffset]
    ];
    const screwHeadGeo = new THREE.CylinderGeometry(0.082, 0.088, 0.034, 24);
    const screwHeadMat = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      roughness: 0.28,
      metalness: 0.88
    });
    const slotGeoA = new THREE.BoxGeometry(0.095, 0.016, 0.02);
    const slotGeoB = new THREE.BoxGeometry(0.02, 0.016, 0.095);
    const slotMat = new THREE.MeshBasicMaterial({ color: 0x05070a });

    screwPositions.forEach(([sx, sy, sz], idx) => {
      const screw = new THREE.Group();
      screw.position.set(sx, sy, sz);
      screw.rotation.y = (idx * 0.43) + 0.25;
      const head = new THREE.Mesh(screwHeadGeo, screwHeadMat);
      head.castShadow = true;
      screw.add(head);
      const slotA = new THREE.Mesh(slotGeoA, slotMat);
      slotA.position.y = 0.013;
      const slotB = new THREE.Mesh(slotGeoB, slotMat);
      slotB.position.y = 0.013;
      screw.add(slotA, slotB);
      switchAssembly.add(screw);
    });

    // 2. Clear Smoked Polycarbonate Switch Housing (Lower + Upper Trapezoidal Shell + Ribs)
    const housingMat = new THREE.MeshPhysicalMaterial({
      color: 0x5ea8ff,
      emissive: 0x0c4499,
      emissiveIntensity: 0.85,
      roughness: 0.16,
      metalness: 0.05,
      transmission: 0.48,
      transparent: true,
      opacity: 0.56,
      ior: 1.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    });

    const lowerHousingGeo = new THREE.BoxGeometry(1.48, 0.22, 1.48);
    const lowerHousing = new THREE.Mesh(lowerHousingGeo, housingMat);
    lowerHousing.position.y = 0.36;
    switchAssembly.add(lowerHousing);

    const upperHousingGeo = new THREE.CylinderGeometry(0.9, 1.04, 0.36, 4, 1);
    upperHousingGeo.rotateY(Math.PI / 4);
    const upperHousing = new THREE.Mesh(upperHousingGeo, housingMat);
    upperHousing.position.y = 0.62;
    switchAssembly.add(upperHousing);

    // Molded polycarbonate structural ribs & side clip tabs around the clear housing
    const ribMat = new THREE.MeshPhysicalMaterial({
      color: 0x8cc8ff,
      emissive: 0x1668d8,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      transparent: true,
      opacity: 0.66,
      clearcoat: 0.9
    });
    const ribOffsets = [-0.42, -0.14, 0.14, 0.42];
    ribOffsets.forEach((offset) => {
      // Front/Back ribs
      [-0.72, 0.72].forEach((zSide) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.46, 0.08), ribMat);
        rib.position.set(offset, 0.52, zSide);
        switchAssembly.add(rib);
      });
      // Left/Right ribs
      [-0.72, 0.72].forEach((xSide) => {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.065), ribMat);
        rib.position.set(xSide, 0.52, offset);
        switchAssembly.add(rib);
      });
    });

    // Side latch tabs on housing plate
    [
      [0, 0.38, 0.77, 0.34, 0.12, 0.08],
      [0, 0.38, -0.77, 0.34, 0.12, 0.08],
      [0.77, 0.38, 0, 0.08, 0.12, 0.34],
      [-0.77, 0.38, 0, 0.08, 0.12, 0.34]
    ].forEach(([x, y, z, w, h, d]) => {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ribMat);
      latch.position.set(x, y, z);
      switchAssembly.add(latch);
    });

    // 3. Glowing LED Core + Inner Sprite Halo inside Switch
    const ledCoreMat = new THREE.MeshBasicMaterial({ color: 0xb8eeff });
    const ledCore = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.46), ledCoreMat);
    ledCore.position.y = 0.46;
    switchAssembly.add(ledCore);

    const haloTex = createRadialGlowTexture('rgba(205, 244, 255, 0.98)', 'rgba(56, 189, 248, 0.65)');
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const coreHalo = new THREE.Sprite(haloMat);
    coreHalo.position.set(0, 0.56, 0);
    coreHalo.scale.set(1.65, 1.3, 1);
    switchAssembly.add(coreHalo);

    // 4. Moving Keycap + MX Stem Assembly (Travels down cleanly along Y on click!)
    const movingGroup = new THREE.Group();
    const restKeyY = 0.66;
    movingGroup.position.y = restKeyY;
    switchAssembly.add(movingGroup);

    // Translucent cyan MX stem below keycap
    const stemMat = new THREE.MeshPhysicalMaterial({
      color: 0x90d5ff,
      emissive: 0x2ca2ff,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      transparent: true,
      opacity: 0.85
    });
    const stemCenter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), stemMat);
    stemCenter.position.y = -0.02;
    movingGroup.add(stemCenter);

    // Matte Black Sculpted Keycap Skirt + Glowing LAUNCH Top
    const { sideGeometry, topGeometry } = buildSculptedKeycapGeometry({
      bottomWidth: 1.72,
      topWidth: 1.24,
      height: 0.62,
      bottomRadius: 0.18,
      topRadius: 0.14
    });

    const keySideMat = new THREE.MeshStandardMaterial({
      color: 0x0b0d12,
      roughness: 0.64,
      metalness: 0.12
    });
    const keySideMesh = new THREE.Mesh(sideGeometry, keySideMat);
    keySideMesh.castShadow = true;
    keySideMesh.receiveShadow = true;
    movingGroup.add(keySideMesh);

    const { map: topColorMap, emissiveMap: topEmissiveMap } = createKeycapTopTextures();
    const keyTopMat = new THREE.MeshStandardMaterial({
      map: topColorMap,
      emissive: new THREE.Color(0x52c8ff),
      emissiveMap: topEmissiveMap,
      emissiveIntensity: 1.45,
      roughness: 0.66,
      metalness: 0.08
    });
    const keyTopMesh = new THREE.Mesh(topGeometry, keyTopMat);
    keyTopMesh.receiveShadow = true;
    movingGroup.add(keyTopMesh);

    // Subtle glowing under-rim inside keycap skirt
    const skirtRim = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 1.48),
      new THREE.MeshBasicMaterial({
        color: 0x2ca2ff,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      })
    );
    skirtRim.rotation.x = Math.PI / 2;
    skirtRim.position.y = 0.015;
    movingGroup.add(skirtRim);

    const clickableMeshes = [keySideMesh, keyTopMesh, upperHousing, lowerHousing, plateMesh];

    // Raycasting helpers
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const updateHitTest = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      return raycaster.intersectObjects(clickableMeshes, false).length > 0;
    };

    const executeLaunchSequence = () => {
      if (state.isLaunching) return;
      state.isLaunching = true;
      state.isPressed = false;
      state.targetTravel = 0; // Spring back sharply!
      state.travelVel = -4.2;
      state.targetGlowPower = 4.6;
      state.shockwaveTime = 0;
      state.camPunch = 1.0;

      currentPhase = 'launching';
      setPressedVisual(false);
      setLaunchPhase('launching');
      playLaunchSwell();

      clearTimeout(bloomTimer);
      clearTimeout(redirectTimer);

      bloomTimer = setTimeout(() => {
        if (disposed) return;
        currentPhase = 'blooming';
        setLaunchPhase('blooming');
      }, HOLD_BEFORE_BLOOM_MS);

      redirectTimer = setTimeout(() => {
        if (disposed) return;
        window.location.href = TARGET_URL;
      }, REDIRECT_AFTER_CLICK_MS);
    };

    triggerRef.current = () => {
      if (state.isLaunching) return;
      state.isPressed = true;
      state.targetTravel = 1;
      state.travel = 0.92;
      playDownThock();
      setPressedVisual(true);
      setTimeout(() => {
        if (!disposed) executeLaunchSequence();
      }, 95);
    };

    resetRef.current = () => {
      clearTimeout(bloomTimer);
      clearTimeout(redirectTimer);
      state.isLaunching = false;
      state.isPressed = false;
      state.targetTravel = 0;
      state.travel = 0;
      state.travelVel = 0;
      state.targetGlowPower = state.isHovered ? 1.55 : 1.0;
      state.shockwaveTime = -1;
      state.camPunch = 0;
      currentPhase = 'idle';
      setPressedVisual(false);
      setLaunchPhase('idle');
    };

    const onPointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      state.mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      state.mouseY = ((e.clientY - rect.top) / rect.height) * 2 - 1;

      if (state.isLaunching) return;
      const hit = updateHitTest(e.clientX, e.clientY);
      if (hit !== state.isHovered) {
        state.isHovered = hit;
        setHovered(hit);
        if (!state.isPressed) {
          state.targetGlowPower = hit ? 1.55 : 1.0;
        }
      }
    };

    const onPointerDown = (e) => {
      if (e.button !== 0 || state.isLaunching) return;
      const hit = updateHitTest(e.clientX, e.clientY);
      if (!hit) return;
      state.isHovered = true;
      state.isPressed = true;
      state.pressStartAt = performance.now();
      state.targetTravel = 1;
      state.targetGlowPower = 2.6;
      setHovered(true);
      setPressedVisual(true);
      playDownThock();
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerUp = () => {
      if (!state.isPressed || state.isLaunching) return;
      // Ensure the physical press bottoms out visibly even on a fast tap
      const elapsed = performance.now() - state.pressStartAt;
      const waitMs = Math.max(0, 75 - elapsed);
      setTimeout(() => {
        if (!disposed) executeLaunchSequence();
      }, waitMs);
    };

    const onKeyDown = (e) => {
      if (e.repeat) return;
      if (e.key === 'r' || e.key === 'R') {
        resetRef.current?.();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!state.isLaunching && !state.isPressed) {
          state.isPressed = true;
          state.targetTravel = 1;
          state.targetGlowPower = 2.6;
          setPressedVisual(true);
          playDownThock();
        }
      }
    };

    const onKeyUp = (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && state.isPressed && !state.isLaunching) {
        executeLaunchSequence();
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      // Scale framing gracefully so switch stays compact and surrounded by atmospheric halo
      const mobileFactor = w < 640 ? 1.24 : 1.0;
      baseCamPos.set(4.15 * mobileFactor, 3.6 * mobileFactor, 4.85 * mobileFactor);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    handleResize();

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', handleResize);

    // Main render & tactile spring loop
    let rafId = 0;
    let lastTime = performance.now();
    const clockStart = lastTime;

    const animate = (now) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const tSec = (now - clockStart) / 1000;

      // Crisp mechanical switch spring physics
      const stiffness = state.isPressed ? 420 : 280;
      const damping = state.isPressed ? 32 : 19;
      const force = (state.targetTravel - state.travel) * stiffness;
      state.travelVel = (state.travelVel + force * dt) * Math.exp(-damping * dt);
      state.travel = Math.max(-0.08, Math.min(1.12, state.travel + state.travelVel * dt));

      // Apply 4mm-scale switch travel vertically
      movingGroup.position.y = restKeyY - state.travel * 0.25;

      // Idle breathing + interactive glow overdrive
      const idleBreath = 1 + Math.sin(tSec * 2.1) * 0.1;
      state.glowPower += (state.targetGlowPower - state.glowPower) * Math.min(1, dt * 10);
      const glow = state.glowPower * (state.isLaunching ? 1.0 : idleBreath);

      switchCoreLight.intensity = 7.2 * glow;
      switchFloorLight.intensity = 2.1 * glow;
      housingMat.emissiveIntensity = 0.85 * glow;
      ribMat.emissiveIntensity = 0.9 * glow;
      stemMat.emissiveIntensity = 1.35 * glow;
      keyTopMat.emissiveIntensity = state.isLaunching
        ? 3.8
        : state.isPressed
          ? 2.7
          : state.isHovered
            ? 2.05
            : 1.45 * idleBreath;

      haloMat.opacity = Math.min(1, 0.72 * glow * 0.55);
      const haloScale = 1.55 + glow * 0.26;
      coreHalo.scale.set(haloScale, haloScale * 0.8, 1);

      floorPoolMat.opacity = Math.min(1, 0.48 + glow * 0.3);
      const poolSize = 5.4 + glow * 0.55;
      floorPool.scale.set(poolSize / 5.6, poolSize / 5.6, 1);

      // Animate orbital floor rings, scanner arcs & rising cyan energy motes
      const spinMult = state.isLaunching ? 4.5 : state.isPressed ? 2.4 : state.isHovered ? 1.65 : 1.0;
      arcGroupA.rotation.y += dt * 0.24 * spinMult;
      arcGroupB.rotation.y -= dt * 0.16 * spinMult;
      orbitRingMats.forEach(({ mat, baseOpacity }, idx) => {
        const pulse = 0.85 + 0.15 * Math.sin(tSec * 2.2 + idx * 1.1);
        mat.opacity = Math.min(0.95, baseOpacity * pulse * (0.7 + glow * 0.45));
      });
      arcMatA.opacity = Math.min(0.95, 0.28 + glow * 0.18);
      arcMatB.opacity = Math.min(0.85, 0.18 + glow * 0.14);
      tickMat.opacity = Math.min(0.85, 0.22 + glow * 0.14);

      const posAttr = moteGeo.attributes.position;
      const moteArr = posAttr.array;
      for (let i = 0; i < moteCount; i++) {
        const meta = moteMeta[i];
        meta.y += dt * meta.speed * (state.isLaunching ? 3.8 : 1.0);
        meta.angle += dt * meta.orbitSpeed * spinMult;
        if (state.isLaunching) meta.radius += dt * 1.9;
        if (meta.y > 2.45 || meta.radius > 4.6) {
          meta.y = 0.06;
          meta.radius = 1.15 + Math.random() * 2.5;
        }
        moteArr[i * 3] = Math.cos(meta.angle) * meta.radius;
        moteArr[i * 3 + 1] = meta.y;
        moteArr[i * 3 + 2] = Math.sin(meta.angle) * meta.radius;
      }
      posAttr.needsUpdate = true;
      moteMat.opacity = Math.min(1, 0.42 + glow * 0.2);

      // Shockwave ring on click release
      if (state.shockwaveTime >= 0) {
        state.shockwaveTime += dt;
        const p = state.shockwaveTime / 0.85;
        if (p < 1) {
          const easedP = 1 - Math.pow(1 - p, 3);
          const s = 1 + easedP * 7.5;
          shockRing.scale.set(s, s, 1);
          ringMat.opacity = (1 - p) * 0.9;
        } else {
          ringMat.opacity = 0;
          state.shockwaveTime = -1;
        }
      }

      // Subtle studio parallax & impact camera punch
      state.camPunch = Math.max(0, state.camPunch - dt * 3.8);
      const targetCamX = baseCamPos.x + state.mouseX * 0.14;
      const targetCamY = baseCamPos.y - state.mouseY * 0.08 - state.travel * 0.06 - state.camPunch * 0.1;
      const targetCamZ = baseCamPos.z - state.camPunch * 0.16;

      camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 6);
      camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 6);
      camera.position.z += (targetCamZ - camera.position.z) * Math.min(1, dt * 6);
      camera.lookAt(0, 0.48 - state.travel * 0.05, 0);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(bloomTimer);
      clearTimeout(redirectTimer);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', handleResize);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      envTexture.dispose();
      topColorMap.dispose();
      topEmissiveMap.dispose();
      poolTex.dispose();
      haloTex.dispose();
      floorAlphaTex.dispose();
      moteTex.dispose();
      floorGeo.dispose();
      moteGeo.dispose();
      sideGeometry.dispose();
      topGeometry.dispose();
      plateGeo.dispose();
      collarGeo.dispose();
      lowerHousingGeo.dispose();
      upperHousingGeo.dispose();
      ringGeo.dispose();
      renderer.dispose();
      if (currentPhase !== 'idle') setLaunchPhase('idle');
    };
  }, []);

  return (
    <div
      style={{
        '--accent': ACCENT_HEX,
        '--accent-glow': ACCENT_GLOW_HEX,
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        overflow: 'hidden',
        background: '#000000',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        cursor: launchPhase === 'idle' && hovered ? 'pointer' : 'default'
      }}
    >
      {/* Full-viewport 3D Three.js stage */}
      <div
        ref={mountRef}
        role="button"
        tabIndex={0}
        aria-label="Press the 3D LAUNCH switch to open SRISHTI 2.7"
        style={{
          width: '100%',
          height: '100%',
          outline: 'none',
          touchAction: 'none',
          transform: pressedVisual ? 'scale(0.996)' : 'scale(1)',
          transition: 'transform 0.08s ease-out'
        }}
      />

      {/* Full-screen radial cyan-white power-up bloom transition */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 20,
          pointerEvents: 'none',
          opacity: launchPhase === 'blooming' ? 1 : 0,
          background:
            'radial-gradient(circle at 50% 50%, #ffffff 0%, #7dd3fc 26%, #1d6bff 58%, #000000 92%)',
          transition: 'opacity 0.44s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
      />
    </div>
  );
}

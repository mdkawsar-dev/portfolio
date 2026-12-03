(() => {
  'use strict';

  const T = window.THREE_ENGINE;
  const canvas = document.getElementById('bg-3d');
  if (!T || !canvas) return;

  let renderer;
  try {
    renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch (_) {
    canvas.hidden = true;
    document.documentElement.classList.add('no-webgl');
    return;
  }

  const state = {
    isDark: getIsDark(),
    isExplore: false,
    isPaused: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    isTabHidden: document.hidden,
    activeFocus: 'core',
    activeSkillFilter: 'all',
    hoveredArtifact: null,
    pointerNdc: new T.Vector2(0, 0),
    pointerSmooth: new T.Vector2(0, 0),
    scrollProgress: 0,
    elapsed: 0
  };

  function getIsDark() {
    const meta = document.querySelector('meta[name="color-scheme"]')?.content;
    if (meta === 'dark') return true;
    if (meta === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  const PALETTES = {
    dark: {
      bg: 0x050912,
      fog: 0x050912,
      coreA: 0x061b3a,
      coreB: 0x0284c7,
      coreRim: 0x34d399,
      corona: 0x38bdf8,
      ringPrimary: 0x38bdf8,
      ringSecondary: 0x34d399,
      ringTertiary: 0x818cf8,
      particleA: 0x38bdf8,
      particleB: 0x34d399,
      wireOpacity: 0.34,
      coronaOpacity: 0.55
    },
    light: {
      bg: 0xedf2f8,
      fog: 0xedf2f8,
      coreA: 0x0c4a6e,
      coreB: 0x0284c7,
      coreRim: 0x059669,
      corona: 0x0284c7,
      ringPrimary: 0x0284c7,
      ringSecondary: 0x059669,
      ringTertiary: 0x4f46e5,
      particleA: 0x0284c7,
      particleB: 0x059669,
      wireOpacity: 0.28,
      coronaOpacity: 0.16
    }
  };

  // --- Scene & Direct High-FPS Renderer (Zero Post-Processing Overhead) ---
  const scene = new T.Scene();
  const initialPal = state.isDark ? PALETTES.dark : PALETTES.light;
  scene.background = new T.Color(initialPal.bg);
  scene.fog = new T.FogExp2(initialPal.fog, state.isDark ? 0.036 : 0.026);

  const camera = new T.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 110);
  camera.position.set(0, 0.35, 7.1);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const controls = new T.OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.enablePan = false;
  controls.minDistance = 2.6;
  controls.maxDistance = 16;
  controls.enabled = false;

  // --- Lighting ---
  const ambientLight = new T.AmbientLight(0xffffff, state.isDark ? 0.72 : 1.4);
  const keyLight = new T.DirectionalLight(0x7dd3fc, 2.2);
  keyLight.position.set(5, 6, 5);
  const rimLight = new T.PointLight(0x34d399, 6.5, 24, 1.5);
  rimLight.position.set(-4.5, -2.5, 3.5);
  const accentLight = new T.PointLight(0x38bdf8, 5.5, 24, 1.5);
  accentLight.position.set(4.5, 3, -4);
  scene.add(ambientLight, keyLight, rimLight, accentLight);

  // --- 1. Morphing Shader Astrolabe Core + Single-Pass Corona Bloom ---
  const coreGroup = new T.Group();
  scene.add(coreGroup);

  const coreUniforms = {
    uTime: { value: 0 },
    uHover: { value: 0 },
    uColorA: { value: new T.Color(initialPal.coreA) },
    uColorB: { value: new T.Color(initialPal.coreB) },
    uColorRim: { value: new T.Color(initialPal.coreRim) },
    uEmissiveBoost: { value: state.isDark ? 1.55 : 0.95 }
  };

  const plasmaMaterial = new T.ShaderMaterial({
    uniforms: coreUniforms,
    vertexShader: `
      uniform float uTime;
      uniform float uHover;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying float vDisp;

      void main() {
        vec3 p = position;
        float wave1 = sin(p.x * 3.1 + uTime * 1.45) * cos(p.y * 2.9 - uTime * 1.2);
        float wave2 = sin(p.z * 3.6 + uTime * 1.85) * 0.5;
        float disp = (wave1 + wave2) * (0.085 + uHover * 0.05);
        vDisp = disp;
        vec3 displaced = p + normal * disp;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uColorRim;
      uniform float uEmissiveBoost;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying float vDisp;

      void main() {
        vec3 normal = normalize(vNormal);
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 2.35);
        float band = smoothstep(-0.11, 0.12, vDisp);
        vec3 base = mix(uColorA, uColorB, band * 0.72);
        vec3 finalCol = mix(base, uColorRim * uEmissiveBoost, fresnel);
        gl_FragColor = vec4(finalCol, 0.97);
      }
    `
  });

  const plasmaMesh = new T.Mesh(new T.IcosahedronGeometry(0.92, 4), plasmaMaterial);
  coreGroup.add(plasmaMesh);

  // Additive Volumetric Corona Shell (replaces heavy multi-pass UnrealBloomPass)
  const coronaUniforms = {
    uColor: { value: new T.Color(initialPal.corona) },
    uOpacity: { value: initialPal.coronaOpacity }
  };
  const coronaMat = new T.ShaderMaterial({
    uniforms: coronaUniforms,
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 normal = normalize(vNormal);
        vec3 viewDir = normalize(vViewPos);
        float rim = pow(max(0.0, dot(normal, -viewDir)), 2.2);
        gl_FragColor = vec4(uColor, rim * uOpacity);
      }
    `
  });
  const coronaMesh = new T.Mesh(new T.IcosahedronGeometry(1.38, 3), coronaMat);
  coreGroup.add(coronaMesh);

  const cageMat = new T.MeshBasicMaterial({
    color: initialPal.ringPrimary,
    wireframe: true,
    transparent: true,
    opacity: initialPal.wireOpacity
  });
  const cageMesh = new T.Mesh(new T.IcosahedronGeometry(1.24, 1), cageMat);
  coreGroup.add(cageMesh);

  function createGimbalRing(radius, tube, colorHex, nodeCount, nodeShape) {
    const ringGroup = new T.Group();
    const ringMat = new T.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: state.isDark ? 0.68 : 0.25,
      metalness: 0.72,
      roughness: 0.25
    });
    const ringMesh = new T.Mesh(new T.TorusGeometry(radius, tube, 12, 72), ringMat);
    ringGroup.add(ringMesh);

    const nodeMat = new T.MeshStandardMaterial({
      color: 0xffffff,
      emissive: colorHex,
      emissiveIntensity: state.isDark ? 1.8 : 0.7,
      roughness: 0.2
    });
    const haloMat = new T.ShaderMaterial({
      uniforms: {
        uColor: { value: new T.Color(colorHex) },
        uOpacity: { value: state.isDark ? 0.55 : 0.2 }
      },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float falloff = pow(max(0.0, dot(normalize(vN), normalize(vV))), 2.8);
          gl_FragColor = vec4(uColor, falloff * uOpacity);
        }
      `
    });
    const nodeGeo = nodeShape === 'oct'
      ? new T.OctahedronGeometry(0.065, 0)
      : new T.SphereGeometry(0.055, 12, 12);
    const haloGeo = new T.SphereGeometry(0.18, 10, 10);

    for (let i = 0; i < nodeCount; i++) {
      const a = (i / nodeCount) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      const node = new T.Mesh(nodeGeo, nodeMat);
      node.position.set(x, y, 0);
      const halo = new T.Mesh(haloGeo, haloMat);
      halo.position.set(x, y, 0);
      ringGroup.add(node, halo);
    }
    return { ringGroup, ringMat, nodeMat, haloMat };
  }

  const ring1 = createGimbalRing(1.56, 0.02, initialPal.ringPrimary, 6, 'sphere');
  ring1.ringGroup.rotation.set(0.55, 0.3, 0);
  const ring2 = createGimbalRing(1.9, 0.015, initialPal.ringSecondary, 4, 'oct');
  ring2.ringGroup.rotation.set(-0.85, 0.45, 0.2);
  const ring3 = createGimbalRing(2.26, 0.011, initialPal.ringTertiary, 3, 'sphere');
  ring3.ringGroup.rotation.set(1.15, -0.4, 0.6);
  coreGroup.add(ring1.ringGroup, ring2.ringGroup, ring3.ringGroup);

  const tickCount = 48;
  const tickGeo = new T.BoxGeometry(0.016, 0.09, 0.016);
  const tickMat = new T.MeshBasicMaterial({ color: initialPal.ringPrimary, transparent: true, opacity: 0.65 });
  const tickMesh = new T.InstancedMesh(tickGeo, tickMat, tickCount);
  const dummy = new T.Object3D();
  for (let i = 0; i < tickCount; i++) {
    const angle = (i / tickCount) * Math.PI * 2;
    const r = 2.38;
    dummy.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0);
    dummy.rotation.set(0, 0, angle + Math.PI / 2);
    dummy.updateMatrix();
    tickMesh.setMatrixAt(i, dummy.matrix);
  }
  tickMesh.instanceMatrix.needsUpdate = true;
  ring3.ringGroup.add(tickMesh);

  // Synaptic Neural Graph
  const graphNodes = [];
  const graphCount = 26;
  for (let i = 0; i < graphCount; i++) {
    const phi = Math.acos(1 - 2 * (i + 0.5) / graphCount);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const radius = 2.55 + (i % 3) * 0.28;
    graphNodes.push(new T.Vector3(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.sin(phi) * Math.sin(theta),
      radius * Math.cos(phi)
    ));
  }
  const linePositions = [];
  for (let i = 0; i < graphCount; i++) {
    for (let j = i + 1; j < graphCount; j++) {
      if (graphNodes[i].distanceTo(graphNodes[j]) < 2.05) {
        linePositions.push(
          graphNodes[i].x, graphNodes[i].y, graphNodes[i].z,
          graphNodes[j].x, graphNodes[j].y, graphNodes[j].z
        );
      }
    }
  }
  const graphLineGeo = new T.BufferGeometry();
  graphLineGeo.setAttribute('position', new T.Float32BufferAttribute(linePositions, 3));
  const graphLineMat = new T.LineBasicMaterial({
    color: initialPal.ringSecondary,
    transparent: true,
    opacity: 0.28
  });
  const graphLines = new T.LineSegments(graphLineGeo, graphLineMat);
  coreGroup.add(graphLines);

  // --- 2. Interactive 3D Project Monoliths ---
  const artifactsGroup = new T.Group();
  scene.add(artifactsGroup);

  const hitTargets = [];
  const artifactMap = new Map();

  function makeHitSphere(radius, id, label) {
    const hit = new T.Mesh(
      new T.SphereGeometry(radius, 10, 10),
      new T.MeshBasicMaterial({ visible: false })
    );
    hit.userData = { artifactId: id, label };
    hitTargets.push(hit);
    return hit;
  }

  // Artifact 01: JJS Firewood Perth
  const jjsGroup = new T.Group();
  jjsGroup.position.set(-4.2, -0.5, -5.2);

  const phoneBodyShape = new T.Shape();
  const pw = 0.72, ph = 1.38, pr = 0.12;
  phoneBodyShape.moveTo(-pw / 2 + pr, -ph / 2);
  phoneBodyShape.lineTo(pw / 2 - pr, -ph / 2);
  phoneBodyShape.quadraticCurveTo(pw / 2, -ph / 2, pw / 2, -ph / 2 + pr);
  phoneBodyShape.lineTo(pw / 2, ph / 2 - pr);
  phoneBodyShape.quadraticCurveTo(pw / 2, ph / 2, pw / 2 - pr, ph / 2);
  phoneBodyShape.lineTo(-pw / 2 + pr, ph / 2);
  phoneBodyShape.quadraticCurveTo(-pw / 2, ph / 2, -pw / 2, ph / 2 - pr);
  phoneBodyShape.lineTo(-pw / 2, -ph / 2 + pr);
  phoneBodyShape.quadraticCurveTo(-pw / 2, -ph / 2, -pw / 2 + pr, -ph / 2);

  const chassisGeo = new T.ExtrudeGeometry(phoneBodyShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2
  });
  chassisGeo.center();
  const phoneChassis = new T.Mesh(
    chassisGeo,
    new T.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.22 })
  );
  jjsGroup.add(phoneChassis);

  const screenUniforms = {
    uTime: { value: 0 },
    uAccent: { value: new T.Color(0x38bdf8) },
    uAccent2: { value: new T.Color(0x34d399) }
  };
  const screenMat = new T.ShaderMaterial({
    uniforms: screenUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uAccent;
      uniform vec3 uAccent2;
      varying vec2 vUv;
      void main() {
        float gridX = smoothstep(0.46, 0.5, abs(fract(vUv.x * 4.0) - 0.5));
        float gridY = smoothstep(0.46, 0.5, abs(fract(vUv.y * 7.0 - uTime * 0.25) - 0.5));
        float wave = 0.5 + 0.5 * sin(vUv.y * 9.0 - uTime * 2.4 + vUv.x * 3.0);
        vec3 bg = mix(vec3(0.05, 0.1, 0.18), uAccent * 0.65, wave * 0.55);
        vec3 card = mix(bg, uAccent2 * 1.25, max(gridX, gridY) * 0.45);
        float buttonBand = smoothstep(0.14, 0.18, vUv.y) * (1.0 - smoothstep(0.24, 0.28, vUv.y));
        card = mix(card, uAccent * 1.4, buttonBand * 0.65);
        gl_FragColor = vec4(card, 1.0);
      }
    `
  });
  const phoneScreen = new T.Mesh(new T.PlaneGeometry(0.6, 1.22), screenMat);
  phoneScreen.position.z = 0.068;
  jjsGroup.add(phoneScreen);

  const payRing1 = new T.Mesh(
    new T.TorusGeometry(0.95, 0.022, 10, 48),
    new T.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.0, metalness: 0.7, roughness: 0.2 })
  );
  payRing1.rotation.set(0.9, 0.4, 0);
  const payRing2 = new T.Mesh(
    new T.TorusGeometry(1.12, 0.018, 10, 48),
    new T.MeshStandardMaterial({ color: 0x34d399, emissive: 0x34d399, emissiveIntensity: 1.0, metalness: 0.7, roughness: 0.2 })
  );
  payRing2.rotation.set(-0.7, 0.6, 0.3);
  jjsGroup.add(payRing1, payRing2, makeHitSphere(1.25, 'jjs', '01 · JJS Firewood Perth (Click for Case Breakdown)'));
  artifactsGroup.add(jjsGroup);
  artifactMap.set('jjs', { group: jjsGroup, label: '01 · JJS Firewood Perth' });

  // Artifact 02: Plantica AI
  const planticaGroup = new T.Group();
  planticaGroup.position.set(0, -1.6, -6.2);

  const crystalShell = new T.Mesh(
    new T.OctahedronGeometry(0.95, 0),
    new T.MeshPhysicalMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.38,
      roughness: 0.14,
      metalness: 0.15,
      transparent: true,
      opacity: 0.48
    })
  );
  const crystalEdges = new T.LineSegments(
    new T.EdgesGeometry(new T.OctahedronGeometry(0.98, 0)),
    new T.LineBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.85 })
  );
  planticaGroup.add(crystalShell, crystalEdges);

  const layerCounts = [3, 4, 2];
  const cnnMat = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x34d399, emissiveIntensity: 1.8 });
  const cnnHaloMat = new T.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false });
  const cnnNodeGeo = new T.SphereGeometry(0.055, 10, 10);
  const cnnHaloGeo = new T.SphereGeometry(0.115, 8, 8);
  const layerPositions = [];
  layerCounts.forEach((cnt, li) => {
    const x = (li - 1) * 0.36;
    const pts = [];
    for (let i = 0; i < cnt; i++) {
      const y = (i - (cnt - 1) / 2) * 0.25;
      const m = new T.Mesh(cnnNodeGeo, cnnMat);
      m.position.set(x, y, 0);
      const h = new T.Mesh(cnnHaloGeo, cnnHaloMat);
      h.position.set(x, y, 0);
      planticaGroup.add(m, h);
      pts.push(new T.Vector3(x, y, 0));
    }
    layerPositions.push(pts);
  });
  const cnnLines = [];
  for (let l = 0; l < layerPositions.length - 1; l++) {
    for (const a of layerPositions[l]) {
      for (const b of layerPositions[l + 1]) {
        cnnLines.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
  }
  const cnnLineGeo = new T.BufferGeometry();
  cnnLineGeo.setAttribute('position', new T.Float32BufferAttribute(cnnLines, 3));
  planticaGroup.add(new T.LineSegments(cnnLineGeo, new T.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })));

  const leafArcMat = new T.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.9 });
  const leafArc1 = new T.Mesh(new T.TorusGeometry(1.18, 0.02, 8, 36, Math.PI * 1.15), leafArcMat);
  leafArc1.rotation.set(0.4, 0.5, 0.3);
  const leafArc2 = new T.Mesh(new T.TorusGeometry(1.18, 0.02, 8, 36, Math.PI * 1.15), leafArcMat);
  leafArc2.rotation.set(-0.4, -0.5, Math.PI + 0.3);
  planticaGroup.add(leafArc1, leafArc2, makeHitSphere(1.25, 'plantica', '02 · Plantica AI Platform (Click for Architecture)'));
  artifactsGroup.add(planticaGroup);
  artifactMap.set('plantica', { group: planticaGroup, label: '02 · Plantica AI' });

  // Artifact 03: Doodle Jump Multiplayer
  const doodleGroup = new T.Group();
  doodleGroup.position.set(4.2, -0.45, -5.2);

  const platMat = new T.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.85,
    metalness: 0.6,
    roughness: 0.25
  });
  [
    [-0.36, -0.58, 0.12],
    [0.32, -0.26, -0.1],
    [-0.25, 0.08, -0.05],
    [0.34, 0.42, 0.14],
    [-0.1, 0.74, 0]
  ].forEach(([x, y, z]) => {
    const plat = new T.Mesh(new T.BoxGeometry(0.48, 0.065, 0.26), platMat);
    plat.position.set(x, y, z);
    doodleGroup.add(plat);
  });

  const jumperMesh = new T.Mesh(
    new T.SphereGeometry(0.13, 14, 14),
    new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x34d399, emissiveIntensity: 1.85, roughness: 0.15 })
  );
  const jumperHalo = new T.Mesh(
    new T.SphereGeometry(0.24, 12, 12),
    new T.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false })
  );
  jumperMesh.add(jumperHalo);
  doodleGroup.add(jumperMesh);

  const beaconMat = new T.MeshStandardMaterial({ color: 0x818cf8, emissive: 0x818cf8, emissiveIntensity: 1.45 });
  const beaconL = new T.Mesh(new T.OctahedronGeometry(0.14, 0), beaconMat);
  beaconL.position.set(-0.95, 0.05, 0);
  const beaconR = new T.Mesh(new T.OctahedronGeometry(0.14, 0), beaconMat);
  beaconR.position.set(0.95, 0.05, 0);
  const beamGeo = new T.CylinderGeometry(0.014, 0.014, 1.9, 6);
  beamGeo.rotateZ(Math.PI / 2);
  const syncBeam = new T.Mesh(beamGeo, new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 }));
  syncBeam.position.set(0, 0.05, 0);
  doodleGroup.add(beaconL, beaconR, syncBeam, makeHitSphere(1.25, 'doodlejump', '03 · Doodle Jump Multiplayer (Click for Architecture)'));
  artifactsGroup.add(doodleGroup);
  artifactMap.set('doodlejump', { group: doodleGroup, label: '03 · Doodle Jump Multiplayer' });

  // --- 3. Interactive GPU Particle Starfield (1,400 Crisp Circular Points) ---
  const starCount = 1400;
  const starPositions = new Float32Array(starCount * 3);
  const starSeeds = new Float32Array(starCount * 3);

  for (let i = 0; i < starCount; i++) {
    const i3 = i * 3;
    const r = 4.5 + Math.random() * 23;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPositions[i3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i3 + 1] = (Math.random() - 0.5) * 18;
    starPositions[i3 + 2] = r * Math.cos(phi) - 3.5;

    starSeeds[i3] = 0.9 + Math.random() * 2.5;
    starSeeds[i3 + 1] = Math.random();
    starSeeds[i3 + 2] = Math.random() * Math.PI * 2;
  }

  const starGeo = new T.BufferGeometry();
  starGeo.setAttribute('position', new T.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('aSeed', new T.BufferAttribute(starSeeds, 3));

  const starUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    uColorA: { value: new T.Color(initialPal.particleA) },
    uColorB: { value: new T.Color(initialPal.particleB) },
    uPointer: { value: new T.Vector2(0, 0) },
    uAlpha: { value: state.isDark ? 0.9 : 0.65 }
  };

  const starMat = new T.ShaderMaterial({
    uniforms: starUniforms,
    transparent: true,
    depthWrite: false,
    blending: state.isDark ? T.AdditiveBlending : T.NormalBlending,
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform vec2 uPointer;
      varying float vMix;
      varying float vPulse;

      void main() {
        vec3 pos = position;
        pos.y += sin(uTime * 0.55 + aSeed.z) * 0.16;
        pos.x += cos(uTime * 0.4 + aSeed.z) * 0.12;
        pos.xy += uPointer * (0.28 / (1.0 + abs(pos.z) * 0.12));
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = aSeed.x * 16.0 * uPixelRatio / max(1.0, -mvPos.z);
        vMix = aSeed.y;
        vPulse = 0.65 + 0.35 * sin(uTime * 1.6 + aSeed.z);
      }
    `,
    fragmentShader: `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uAlpha;
      varying float vMix;
      varying float vPulse;

      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        float alpha = smoothstep(0.5, 0.05, dist) * uAlpha * vPulse;
        if (alpha < 0.01) discard;
        vec3 col = mix(uColorA, uColorB, vMix);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const starField = new T.Points(starGeo, starMat);
  scene.add(starField);

  // --- Theme & Skill Filter Synchronization ---
  function applyThemePalette() {
    state.isDark = getIsDark();
    const pal = state.isDark ? PALETTES.dark : PALETTES.light;
    scene.background.setHex(pal.bg);
    scene.fog.color.setHex(pal.fog);
    scene.fog.density = state.isDark ? 0.036 : 0.026;

    coreUniforms.uColorA.value.setHex(pal.coreA);
    coreUniforms.uColorB.value.setHex(pal.coreB);
    coreUniforms.uColorRim.value.setHex(pal.coreRim);
    coreUniforms.uEmissiveBoost.value = state.isDark ? 1.55 : 0.95;

    coronaUniforms.uColor.value.setHex(pal.corona);
    coronaUniforms.uOpacity.value = pal.coronaOpacity;

    cageMat.color.setHex(pal.ringPrimary);
    cageMat.opacity = pal.wireOpacity;
    ring1.ringMat.color.setHex(pal.ringPrimary);
    ring1.ringMat.emissive.setHex(pal.ringPrimary);
    ring1.haloMat.uniforms.uColor.value.setHex(pal.ringPrimary);
    ring1.haloMat.uniforms.uOpacity.value = state.isDark ? 0.55 : 0.2;

    ring2.ringMat.color.setHex(pal.ringSecondary);
    ring2.ringMat.emissive.setHex(pal.ringSecondary);
    ring2.haloMat.uniforms.uColor.value.setHex(pal.ringSecondary);
    ring2.haloMat.uniforms.uOpacity.value = state.isDark ? 0.55 : 0.2;

    ring3.ringMat.color.setHex(pal.ringTertiary);
    ring3.ringMat.emissive.setHex(pal.ringTertiary);
    ring3.haloMat.uniforms.uColor.value.setHex(pal.ringTertiary);
    ring3.haloMat.uniforms.uOpacity.value = state.isDark ? 0.55 : 0.2;

    tickMat.color.setHex(pal.ringPrimary);

    starUniforms.uColorA.value.setHex(pal.particleA);
    starUniforms.uColorB.value.setHex(pal.particleB);
    starUniforms.uAlpha.value = state.isDark ? 0.9 : 0.65;
    starMat.blending = state.isDark ? T.AdditiveBlending : T.NormalBlending;
    starMat.needsUpdate = true;

    ambientLight.intensity = state.isDark ? 0.72 : 1.4;
    renderFrame();
  }

  function applySkillSignature(filter) {
    state.activeSkillFilter = filter;
    const presets = {
      all: [0x38bdf8, 0x34d399],
      'app-backend': [0x0ea5e9, 0x38bdf8],
      'ai-ml': [0x34d399, 0xa78bfa],
      'cs-tools': [0x818cf8, 0x38bdf8]
    };
    const [a, b] = presets[filter] || presets.all;
    starUniforms.uColorA.value.setHex(a);
    starUniforms.uColorB.value.setHex(b);
    coreUniforms.uColorRim.value.setHex(b);
    coronaUniforms.uColor.value.setHex(a);
    renderFrame();
  }

  // --- Camera Waypoints & Raycasting ---
  const raycaster = new T.Raycaster();
  const tooltipEl = document.getElementById('scene-tooltip');
  const camTargetGoal = new T.Vector3(0, 0, 0);
  const camPosGoal = new T.Vector3(0, 0.35, 7.1);
  const currentLookAt = new T.Vector3(0, 0, 0);
  const _scaleVec = new T.Vector3(1, 1, 1);

  function computeScrollGoals() {
    const isNarrow = window.innerWidth < 896;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    state.scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));

    const heroCoreX = isNarrow ? 0.6 : 1.05;
    const heroCoreY = isNarrow ? 1.9 : 0.15;
    const heroCoreZ = isNarrow ? -3.8 : -0.9;
    coreGroup.position.set(
      T.MathUtils.lerp(coreGroup.position.x, heroCoreX, 0.14),
      T.MathUtils.lerp(coreGroup.position.y, heroCoreY, 0.14),
      T.MathUtils.lerp(coreGroup.position.z, heroCoreZ, 0.14)
    );

    if (state.isExplore) {
      if (state.activeFocus === 'core') {
        camTargetGoal.copy(coreGroup.position);
      } else {
        const targetArt = artifactMap.get(state.activeFocus);
        if (targetArt) camTargetGoal.copy(targetArt.group.position);
      }
      return;
    }

    const p = state.scrollProgress;
    if (p < 0.25) {
      camPosGoal.set(state.pointerSmooth.x * 0.45, 0.35 + state.pointerSmooth.y * 0.25, isNarrow ? 8.6 : 7.1);
      camTargetGoal.set(heroCoreX * 0.5, 0, 0);
    } else if (p < 0.52) {
      const t = (p - 0.25) / 0.27;
      camPosGoal.set(
        state.pointerSmooth.x * 0.4,
        T.MathUtils.lerp(0.35, -0.75, t) + state.pointerSmooth.y * 0.25,
        T.MathUtils.lerp(7.1, -0.5, t)
      );
      camTargetGoal.set(0, T.MathUtils.lerp(0, -0.95, t), T.MathUtils.lerp(0, -5.6, t));
    } else if (p < 0.78) {
      const t = (p - 0.52) / 0.26;
      camPosGoal.set(
        Math.sin(t * Math.PI) * 3.2 + state.pointerSmooth.x * 0.35,
        -0.5 + t * 1.4,
        T.MathUtils.lerp(-0.5, 5.2, t)
      );
      camTargetGoal.set(0, 0.2, -1.5);
    } else {
      const t = (p - 0.78) / 0.22;
      camPosGoal.set(
        T.MathUtils.lerp(0.8, -0.6, t) + state.pointerSmooth.x * 0.3,
        T.MathUtils.lerp(0.9, 0.35, t),
        T.MathUtils.lerp(5.2, 8.2, t)
      );
      camTargetGoal.set(0, 0, -1.2);
    }
  }

  function focusPreset(preset) {
    state.activeFocus = preset;
    if (preset === 'core') {
      camTargetGoal.copy(coreGroup.position);
      camPosGoal.set(coreGroup.position.x, coreGroup.position.y + 0.45, coreGroup.position.z + 5.4);
    } else {
      const art = artifactMap.get(preset);
      if (art) {
        camTargetGoal.copy(art.group.position);
        camPosGoal.set(art.group.position.x, art.group.position.y + 0.35, art.group.position.z + 3.4);
      }
    }
    if (state.isExplore) {
      camera.position.copy(camPosGoal);
      controls.target.copy(camTargetGoal);
      controls.update();
    }
    renderFrame();
  }

  function setExploreMode(enabled) {
    state.isExplore = enabled;
    controls.enabled = enabled;
    document.documentElement.classList.toggle('explore-3d', enabled);
    if (enabled) {
      focusPreset(state.activeFocus);
    } else {
      state.hoveredArtifact = null;
      if (tooltipEl) tooltipEl.hidden = true;
      canvas.style.cursor = 'default';
    }
    renderFrame();
  }

  // --- Pointer Events & Raycasting ---
  window.addEventListener('pointermove', (event) => {
    state.pointerNdc.x = (event.clientX / window.innerWidth) * 2 - 1;
    state.pointerNdc.y = -(event.clientY / window.innerHeight) * 2 + 1;

    if (state.isExplore) {
      raycaster.setFromCamera(state.pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length > 0) {
        const hit = hits[0].object;
        state.hoveredArtifact = hit.userData.artifactId;
        canvas.style.cursor = 'pointer';
        if (tooltipEl) {
          tooltipEl.textContent = hit.userData.label;
          tooltipEl.style.setProperty('--tx', `${event.clientX}px`);
          tooltipEl.style.setProperty('--ty', `${event.clientY}px`);
          tooltipEl.hidden = false;
        }
      } else {
        state.hoveredArtifact = null;
        canvas.style.cursor = 'grab';
        if (tooltipEl) tooltipEl.hidden = true;
      }
    }
  }, { passive: true });

  canvas.addEventListener('click', () => {
    if (!state.isExplore || !state.hoveredArtifact) return;
    const modal = document.getElementById(`modal-${state.hoveredArtifact}`);
    if (modal && typeof modal.showModal === 'function') {
      modal.showModal();
    }
  });

  // --- Animation Loop (Direct Render + Zero Allocations) ---
  let rafId = 0;
  let lastTime = performance.now();

  function renderFrame() {
    renderer.render(scene, camera);
  }

  function animate(now) {
    if (state.isPaused || state.isTabHidden) {
      rafId = 0;
      return;
    }

    const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
    lastTime = now;
    state.elapsed += dt;
    const t = state.elapsed;

    state.pointerSmooth.lerp(state.pointerNdc, 0.12);
    coreUniforms.uTime.value = t;
    starUniforms.uTime.value = t;
    starUniforms.uPointer.value.copy(state.pointerSmooth);
    screenUniforms.uTime.value = t;

    plasmaMesh.rotation.y = t * 0.25;
    cageMesh.rotation.y = -t * 0.16;
    cageMesh.rotation.x = Math.sin(t * 0.25) * 0.18;
    ring1.ringGroup.rotation.z = t * 0.35;
    ring2.ringGroup.rotation.x = -0.85 + Math.sin(t * 0.4) * 0.15;
    ring2.ringGroup.rotation.z = -t * 0.26;
    ring3.ringGroup.rotation.z = t * 0.18;
    graphLines.rotation.y = t * 0.09;
    starField.rotation.y = t * 0.02;

    jjsGroup.position.y = -0.5 + Math.sin(t * 1.1) * 0.12;
    jjsGroup.rotation.y = Math.sin(t * 0.55) * 0.35 + (state.hoveredArtifact === 'jjs' ? 0.5 : 0);
    payRing1.rotation.z = t * 0.95;
    payRing2.rotation.x = -0.7 + t * 0.7;

    planticaGroup.position.y = -1.6 + Math.sin(t * 1.05 + 1.4) * 0.13;
    crystalShell.rotation.y = t * 0.45;
    crystalEdges.rotation.y = -t * 0.3;
    leafArc1.rotation.z = 0.3 + t * 0.58;
    leafArc2.rotation.z = Math.PI + 0.3 - t * 0.58;

    doodleGroup.position.y = -0.45 + Math.sin(t * 1.15 + 2.6) * 0.12;
    doodleGroup.rotation.y = Math.sin(t * 0.5 + 1) * 0.3;
    const bounceCycle = (t * 1.45) % 1;
    const bounceY = -0.45 + Math.sin(bounceCycle * Math.PI) * 1.15;
    jumperMesh.position.set(Math.sin(t * 1.1) * 0.22, bounceY, 0);
    beaconL.rotation.y = t * 1.4;
    beaconR.rotation.y = -t * 1.4;

    artifactMap.forEach((entry, key) => {
      const s = state.hoveredArtifact === key ? 1.16 : 1.0;
      _scaleVec.set(s, s, s);
      entry.group.scale.lerp(_scaleVec, 0.16);
    });

    computeScrollGoals();

    if (state.isExplore) {
      controls.target.lerp(camTargetGoal, 0.14);
      controls.update();
    } else {
      camera.position.lerp(camPosGoal, 0.13);
      currentLookAt.lerp(camTargetGoal, 0.14);
      camera.lookAt(currentLookAt);
    }

    renderFrame();
    rafId = requestAnimationFrame(animate);
  }

  function startLoop() {
    if (!rafId && !state.isPaused && !state.isTabHidden) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(animate);
    }
  }

  function setPaused(paused) {
    state.isPaused = paused;
    if (paused && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!paused) {
      startLoop();
    }
    renderFrame();
  }

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, 1.5);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    starUniforms.uPixelRatio.value = pr;
    renderFrame();
  });

  document.addEventListener('visibilitychange', () => {
    state.isTabHidden = document.hidden;
    if (state.isTabHidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!state.isTabHidden) {
      startLoop();
    }
  });

  window.PORTFOLIO_3D = {
    applyThemePalette,
    applySkillSignature,
    setExploreMode,
    focusPreset,
    setPaused,
    hoverArtifact(id) {
      state.hoveredArtifact = id;
      renderFrame();
    },
    getState: () => ({ ...state })
  };

  coreGroup.position.set(
    window.innerWidth < 896 ? 0.6 : 1.05,
    window.innerWidth < 896 ? 1.9 : 0.15,
    window.innerWidth < 896 ? -3.8 : -0.9
  );
  computeScrollGoals();
  camera.position.copy(camPosGoal);
  camera.lookAt(camTargetGoal);
  renderFrame();
  startLoop();
})();

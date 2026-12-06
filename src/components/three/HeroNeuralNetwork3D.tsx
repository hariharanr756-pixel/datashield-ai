import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface LayerInspectInfo {
  layer: string;
  role: string;
  status: string;
  detail: string;
}

const LAYER_INFO: LayerInspectInfo[] = [
  {
    layer: 'Layer 1 · Corpus Ingestion',
    role: 'Raw CSV / JSON Instruction Stream',
    status: 'Validated',
    detail: 'Immutable snapshot hashing, missing-value auditing, and schema validation prior to tokenization.',
  },
  {
    layer: 'Layer 2 · Feature Space Projection',
    role: 'TF-IDF & Lexical Geometry',
    status: 'Active',
    detail: 'Sparse n-gram vectors paired with token entropy, rare-token burstiness, and 3D semantic coordinates.',
  },
  {
    layer: 'Layer 3 · Defense Shield Gate',
    role: '7-Algorithm Anomaly Ensemble',
    status: 'Inspecting',
    detail: 'Isolation Forest, Local Outlier Factor, Label Inconsistency, and Duplicate filters isolate corrupted vectors.',
  },
  {
    layer: 'Layer 4 · Verified Training Corpus',
    role: 'Mitigated & Leakage-Free Split',
    status: 'Protected',
    detail: 'Quarantined anomalies segregated into versioned branches before stratified model evaluation.',
  },
];

function detectSoftwareGl(): { webglSupported: boolean; isSoftwareGl: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { webglSupported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {
      webglSupported: true,
      isSoftwareGl: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
    };
  } catch {
    return { webglSupported: false, isSoftwareGl: true };
  }
}

export function HeroNeuralNetwork3D() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedLayer, setSelectedLayer] = useState<LayerInspectInfo>(LAYER_INFO[2]);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const { webglSupported, isSoftwareGl } = detectSoftwareGl();
    if (!webglSupported) {
      setWebglError(true);
      return;
    }

    const width = mount.clientWidth || 640;
    const height = mount.clientHeight || 480;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060d1b');
    scene.fog = new THREE.FogExp2('#060d1b', 0.042);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(0.8, 2.4, 11.4);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = false;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    // Procedural studio reflection environment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // 3-point balanced studio lighting (warm key, cool hemisphere fill, cyan rim)
    const hemiLight = new THREE.HemisphereLight('#7dd3fc', '#0b1629', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff5e6', 1.35);
    keyLight.position.set(8, 10, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#06b6d4', 1.15);
    rimLight.position.set(-9, 3, -6);
    scene.add(rimLight);

    // Subtle grounded reference ring plane
    const gridRingGeo = new THREE.RingGeometry(4.9, 5.02, 64);
    const gridRingMat = new THREE.MeshBasicMaterial({
      color: '#1e3a5f',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const gridRing = new THREE.Mesh(gridRingGeo, gridRingMat);
    gridRing.rotation.x = -Math.PI / 2;
    gridRing.position.y = -2.5;
    scene.add(gridRing);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Composite central Defense Shield Core (multi-part procedural geometry)
    const shieldCoreGroup = new THREE.Group();
    shieldCoreGroup.position.set(0.65, 0, 0);

    const hexShape = new THREE.Shape();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const r = 1.55;
      if (i === 0) hexShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else hexShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    hexShape.closePath();

    const hexHole = new THREE.Path();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const r = 1.24;
      if (i === 0) hexHole.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else hexHole.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    hexHole.closePath();
    hexShape.holes.push(hexHole);

    const shieldFrameGeo = new THREE.ExtrudeGeometry(hexShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    shieldFrameGeo.center();
    const shieldFrameMat = new THREE.MeshStandardMaterial({
      color: '#0e7490',
      metalness: 0.85,
      roughness: 0.22,
      emissive: '#083344',
      emissiveIntensity: 0.45,
    });
    const shieldFrame = new THREE.Mesh(shieldFrameGeo, shieldFrameMat);
    shieldFrame.rotation.y = Math.PI / 2;
    shieldCoreGroup.add(shieldFrame);

    const innerRingGeo = new THREE.TorusGeometry(1.12, 0.045, 16, 48);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      metalness: 0.4,
      roughness: 0.25,
      emissive: '#06b6d4',
      emissiveIntensity: 0.55,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.y = Math.PI / 2;
    shieldCoreGroup.add(innerRing);

    const shieldMembraneGeo = new THREE.CylinderGeometry(1.18, 1.18, 0.04, 6);
    const shieldMembraneMat = new THREE.MeshStandardMaterial({
      color: '#14b8a6',
      metalness: 0.2,
      roughness: 0.35,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const shieldMembrane = new THREE.Mesh(shieldMembraneGeo, shieldMembraneMat);
    shieldMembrane.rotation.z = Math.PI / 2;
    shieldCoreGroup.add(shieldMembrane);
    rootGroup.add(shieldCoreGroup);

    // 4-Layer Neural Topology Nodes
    const layerX = [-3.9, -1.5, 0.65, 3.6];
    const layerCounts = [12, 16, 10, 12];
    interface NodeDef {
      pos: THREE.Vector3;
      layerIdx: number;
      isAnomaly: boolean;
    }
    const nodes: NodeDef[] = [];

    layerCounts.forEach((count, lIdx) => {
      const radius = lIdx === 2 ? 1.85 : lIdx === 1 ? 2.25 : 1.95;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + lIdx * 0.45;
        const r = radius * (i % 2 === 0 ? 1 : 0.62);
        const y = Math.sin(angle) * r;
        const z = Math.cos(angle) * r;
        const isAnomaly = (lIdx === 0 || lIdx === 1) && i % 5 === 0;
        nodes.push({
          pos: new THREE.Vector3(layerX[lIdx], y, z),
          layerIdx: lIdx,
          isAnomaly,
        });
      }
    });

    const nodeGeo = new THREE.IcosahedronGeometry(0.14, 2);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.45,
      roughness: 0.28,
    });
    const instancedNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodes.length);
    instancedNodes.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    nodes.forEach((n, idx) => {
      dummy.position.copy(n.pos);
      const scale = n.isAnomaly ? 1.25 : n.layerIdx === 2 ? 1.1 : 0.92;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      instancedNodes.setMatrixAt(idx, dummy.matrix);

      if (n.isAnomaly) {
        color.set('#f59e0b');
      } else if (n.layerIdx === 3) {
        color.set('#14b8a6');
      } else if (n.layerIdx === 2) {
        color.set('#22d3ee');
      } else {
        color.set('#38bdf8');
      }
      instancedNodes.setColorAt(idx, color);
    });
    instancedNodes.instanceMatrix.needsUpdate = true;
    if (instancedNodes.instanceColor) instancedNodes.instanceColor.needsUpdate = true;
    instancedNodes.computeBoundingSphere();
    rootGroup.add(instancedNodes);

    // Synaptic edges between adjacent layers
    const edgePositions: number[] = [];
    const edgeColors: number[] = [];
    const normalEdgeCol = new THREE.Color('#0e4a6b');
    const anomalyEdgeCol = new THREE.Color('#b45309');

    interface SignalPath {
      from: THREE.Vector3;
      to: THREE.Vector3;
      phase: number;
      speed: number;
      blocked: boolean;
    }
    const signalPaths: SignalPath[] = [];

    for (let l = 0; l < 3; l++) {
      const srcNodes = nodes.filter((n) => n.layerIdx === l);
      const dstNodes = nodes.filter((n) => n.layerIdx === l + 1);
      srcNodes.forEach((src, sIdx) => {
        for (let k = 0; k < 2; k++) {
          const dst = dstNodes[(sIdx * 2 + k) % dstNodes.length];
          // Anomalies get deflected at Layer 2 Defense Gate instead of reaching Layer 3
          if (src.isAnomaly && l === 2) continue;
          edgePositions.push(src.pos.x, src.pos.y, src.pos.z, dst.pos.x, dst.pos.y, dst.pos.z);
          const ec = src.isAnomaly ? anomalyEdgeCol : normalEdgeCol;
          edgeColors.push(ec.r, ec.g, ec.b, ec.r, ec.g, ec.b);

          if ((sIdx + k) % 2 === 0) {
            signalPaths.push({
              from: src.pos,
              to: dst.pos,
              phase: ((sIdx * 0.27 + l * 0.31) % 1),
              speed: 0.35 + ((sIdx + k) % 3) * 0.1,
              blocked: src.isAnomaly && l === 1,
            });
          }
        }
      });
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
    lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(edgeColors, 3));
    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
    });
    const edgeLines = new THREE.LineSegments(lineGeo, lineMat);
    rootGroup.add(edgeLines);

    // Animated signal packets (InstancedMesh)
    const packetGeo = new THREE.SphereGeometry(0.055, 10, 10);
    const packetMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const packetMesh = new THREE.InstancedMesh(packetGeo, packetMat, signalPaths.length);
    packetMesh.frustumCulled = false;
    signalPaths.forEach((p, idx) => {
      color.set(p.blocked ? '#ef4444' : '#67e8f9');
      packetMesh.setColorAt(idx, color);
    });
    if (packetMesh.instanceColor) packetMesh.instanceColor.needsUpdate = true;
    rootGroup.add(packetMesh);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 7;
    controls.maxDistance = 17;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.minPolarAngle = Math.PI * 0.25;

    // Click raycasting on neural nodes to inspect layer
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(instancedNodes, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const node = nodes[hits[0].instanceId];
        if (node) {
          setSelectedLayer(LAYER_INFO[node.layerIdx]);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 640;
      const h = mount.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation loop with software WebGL fenceSync pacing
    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();
    const _vec = new THREE.Vector3();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 90);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    function tick() {
      if (disposed) return;
      const elapsed = clock.getElapsedTime();

      rootGroup.rotation.y = Math.sin(elapsed * 0.16) * 0.22;
      innerRing.rotation.z = elapsed * 0.35;

      for (let i = 0; i < signalPaths.length; i++) {
        const sp = signalPaths[i];
        const t = (elapsed * sp.speed + sp.phase) % 1;
        const effT = sp.blocked ? Math.min(t, 0.82) : t;
        _vec.lerpVectors(sp.from, sp.to, effT);
        dummy.position.copy(_vec);
        dummy.scale.setScalar(sp.blocked && t > 0.78 ? 1.5 : 1.0);
        dummy.updateMatrix();
        packetMesh.setMatrixAt(i, dummy.matrix);
      }
      packetMesh.instanceMatrix.needsUpdate = true;

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      packetGeo.dispose();
      packetMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      shieldFrameGeo.dispose();
      shieldFrameMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      shieldMembraneGeo.dispose();
      shieldMembraneMat.dispose();
      gridRingGeo.dispose();
      gridRingMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-[460px] lg:h-[520px] rounded-xl border border-slate-800/90 bg-[#060d1b] overflow-hidden">
      {webglError ? (
        <div className="flex flex-col items-center justify-center h-full p-8 text-center">
          <p className="font-display text-base font-semibold text-white">
            Interactive 3D Topology Preview
          </p>
          <p className="mt-2 text-sm text-slate-400 max-w-md">
            WebGL acceleration is unavailable on this browser context. All detection, simulation, and analytics modules remain fully operational.
          </p>
        </div>
      ) : (
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Minimal top-left caption */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 flex items-center justify-between text-xs text-slate-400">
        <span className="font-medium text-slate-200">
          Interactive 3D Neural Defense Pipeline
        </span>
        <span className="hidden sm:inline text-slate-400">
          Drag to orbit · Scroll to zoom · Click nodes to inspect
        </span>
      </div>

      {/* Bottom compact inspection bar (solid dark backing, zero backdrop-filter over WebGL) */}
      <div className="absolute bottom-3 left-3 right-3 rounded-lg bg-[#081020]/95 border border-slate-800/90 px-4 py-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-cyan-400">{selectedLayer.layer}</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-slate-300">{selectedLayer.role}</span>
            </div>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              {selectedLayer.detail}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {LAYER_INFO.map((item, idx) => (
              <button
                key={item.layer}
                type="button"
                onClick={() => setSelectedLayer(item)}
                className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap ${
                  selectedLayer.layer === item.layer
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                L{idx + 1}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

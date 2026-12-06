import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import type { SampleRecord } from '../../types/datashield';
import { Button, FieldInput, Panel, SectionHeader } from '../ui/primitives';
import { formatScore } from '../../lib/utils';

interface DatasetExplorer3DProps {
  samples: SampleRecord[];
  experimentName?: string;
  onQuarantineSample?: (sampleId: string) => Promise<void>;
}

type StatusFilter = 'all' | 'normal' | 'suspicious' | 'quarantined' | 'simulated_poison';
type CameraPreset = 'overview' | 'anomaly' | 'quarantine' | 'top';

function detectWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return {
      supported: true,
      isSoftwareGl: /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu),
    };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

export function DatasetExplorer3D({
  samples,
  experimentName,
  onQuarantineSample,
}: DatasetExplorer3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [revealSimulatedGroundTruth, setRevealSimulatedGroundTruth] = useState(false);
  const [selectedSample, setSelectedSample] = useState<SampleRecord | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [quarantining, setQuarantining] = useState(false);

  const filteredSamples = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return samples.filter((s) => {
      if (statusFilter === 'normal' && s.status !== 'normal' && s.status !== 'mitigated') {
        return false;
      }
      if (statusFilter === 'suspicious' && s.status !== 'suspicious') return false;
      if (statusFilter === 'quarantined' && s.status !== 'quarantined') return false;
      if (statusFilter === 'simulated_poison' && !s.isSimulatedPoison) return false;
      if (q) {
        return (
          s.id.toLowerCase().includes(q) ||
          s.text.toLowerCase().includes(q) ||
          s.label.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [samples, statusFilter, searchQuery]);

  const counts = useMemo(() => {
    let normal = 0;
    let suspicious = 0;
    let quarantined = 0;
    let simulated = 0;
    for (const s of samples) {
      if (s.status === 'quarantined') quarantined++;
      else if (s.status === 'suspicious') suspicious++;
      else normal++;
      if (s.isSimulatedPoison) simulated++;
    }
    return { normal, suspicious, quarantined, simulated };
  }, [samples]);

  // Mutable refs for Three.js bridge so UI state changes never destroy WebGL context
  const samplesRef = useRef<SampleRecord[]>(filteredSamples);
  const revealTruthRef = useRef<boolean>(revealSimulatedGroundTruth);
  const selectedIdRef = useRef<string | null>(selectedSample?.id ?? null);
  const targetCameraRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const rebuildInstancesRef = useRef<(() => void) | null>(null);

  samplesRef.current = filteredSamples;
  revealTruthRef.current = revealSimulatedGroundTruth;
  selectedIdRef.current = selectedSample?.id ?? null;

  useEffect(() => {
    rebuildInstancesRef.current?.();
    requestRenderRef.current?.();
  }, [filteredSamples, revealSimulatedGroundTruth, selectedSample]);

  useEffect(() => {
    if (cameraPreset === 'overview') {
      targetCameraRef.current = {
        pos: new THREE.Vector3(10.5, 7.2, 11.8),
        target: new THREE.Vector3(0, 0.2, 0),
      };
    } else if (cameraPreset === 'anomaly') {
      targetCameraRef.current = {
        pos: new THREE.Vector3(7.5, 5.8, 7.5),
        target: new THREE.Vector3(0, 2.2, 0),
      };
    } else if (cameraPreset === 'quarantine') {
      targetCameraRef.current = {
        pos: new THREE.Vector3(7.5, -1.6, 8.4),
        target: new THREE.Vector3(0, -3.2, 0),
      };
    } else if (cameraPreset === 'top') {
      targetCameraRef.current = {
        pos: new THREE.Vector3(0.01, 16.5, 0.01),
        target: new THREE.Vector3(0, 0, 0),
      };
    }
    requestRenderRef.current?.();
  }, [cameraPreset]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const { supported, isSoftwareGl } = detectWebGL();
    if (!supported) {
      setWebglUnavailable(true);
      return;
    }

    const width = mount.clientWidth || 960;
    const height = mount.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050b17');
    scene.fog = new THREE.FogExp2('#050b17', 0.022);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    camera.position.set(10.5, 7.2, 11.8);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // 3-point lighting rig
    scene.add(new THREE.HemisphereLight('#bae6fd', '#0b1629', 0.9));
    const keyLight = new THREE.DirectionalLight('#fff4e5', 1.25);
    keyLight.position.set(12, 16, 10);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#06b6d4', 0.95);
    rimLight.position.set(-12, 4, -10);
    scene.add(rimLight);

    // Reference spatial strata: Normal plane (y=-1.4) + Quarantine Containment Plane (y=-3.6)
    const normalGrid = new THREE.GridHelper(16, 16, '#1e3a5f', '#0f2138');
    normalGrid.position.y = -1.4;
    scene.add(normalGrid);

    const quarantinePlaneGeo = new THREE.RingGeometry(0.4, 6.2, 48);
    const quarantinePlaneMat = new THREE.MeshBasicMaterial({
      color: '#475569',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
    });
    const quarantinePlane = new THREE.Mesh(quarantinePlaneGeo, quarantinePlaneMat);
    quarantinePlane.rotation.x = -Math.PI / 2;
    quarantinePlane.position.y = -3.7;
    scene.add(quarantinePlane);

    // Selection halo indicator
    const haloGeo = new THREE.RingGeometry(0.28, 0.38, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      side: THREE.DoubleSide,
    });
    const selectionHalo = new THREE.Mesh(haloGeo, haloMat);
    selectionHalo.visible = false;
    scene.add(selectionHalo);

    // Pre-allocated InstancedMesh supporting up to 5,000 samples smoothly
    const MAX_INSTANCES = 5000;
    const nodeGeo = new THREE.IcosahedronGeometry(0.18, 2);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.35,
      roughness: 0.32,
    });
    const instancedMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, MAX_INSTANCES);
    instancedMesh.frustumCulled = false;
    instancedMesh.count = 0;
    scene.add(instancedMesh);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const rebuildInstances = () => {
      const list = samplesRef.current;
      const revealTruth = revealTruthRef.current;
      const selectedId = selectedIdRef.current;
      const count = Math.min(list.length, MAX_INSTANCES);
      instancedMesh.count = count;
      selectionHalo.visible = false;

      for (let i = 0; i < count; i++) {
        const s = list[i];
        const coords = s.embedding3d ?? [
          ((i % 15) - 7) * 0.7,
          s.status === 'quarantined' ? -3.4 : s.status === 'suspicious' ? 2.1 : 0,
          (Math.floor(i / 15) - 5) * 0.7,
        ];

        dummy.position.set(coords[0], coords[1], coords[2]);
        const isSelected = s.id === selectedId;
        const scale = isSelected
          ? 1.75
          : s.status === 'suspicious'
          ? 1.28
          : revealTruth && s.isSimulatedPoison
          ? 1.32
          : 0.92;
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        instancedMesh.setMatrixAt(i, dummy.matrix);

        if (s.status === 'quarantined') {
          color.set('#8b5cf6');
        } else if (revealTruth && s.isSimulatedPoison) {
          color.set('#ef4444');
        } else if (s.status === 'suspicious') {
          color.set('#f59e0b');
        } else if (s.status === 'mitigated') {
          color.set('#14b8a6');
        } else {
          color.set('#38bdf8');
        }
        instancedMesh.setColorAt(i, color);

        if (isSelected) {
          selectionHalo.position.set(coords[0], coords[1], coords[2]);
          selectionHalo.visible = true;
        }
      }
      instancedMesh.instanceMatrix.needsUpdate = true;
      if (instancedMesh.instanceColor) instancedMesh.instanceColor.needsUpdate = true;
      instancedMesh.computeBoundingSphere();
    };

    rebuildInstancesRef.current = rebuildInstances;
    rebuildInstances();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3;
    controls.maxDistance = 32;

    // On-demand coalesced rendering + software WebGL fenceSync pacing
    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 85);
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

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(0.1, clock.getDelta());

        let animating = false;
        if (targetCameraRef.current) {
          const t = targetCameraRef.current;
          const factor = 1 - Math.exp(-6.5 * Math.max(0.016, dt));
          camera.position.lerp(t.pos, factor);
          controls.target.lerp(t.target, factor);
          if (
            camera.position.distanceTo(t.pos) < 0.05 &&
            controls.target.distanceTo(t.target) < 0.05
          ) {
            camera.position.copy(t.pos);
            controls.target.copy(t.target);
            targetCameraRef.current = null;
          } else {
            animating = true;
          }
        }

        if (selectionHalo.visible) {
          selectionHalo.lookAt(camera.position);
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || animating) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      targetCameraRef.current = null;
    });

    // Raycasting click selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(instancedMesh, false);
      if (hits.length > 0 && hits[0].instanceId !== undefined) {
        const hitSample = samplesRef.current[hits[0].instanceId];
        if (hitSample) {
          setSelectedSample(hitSample);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 960;
      const h = mount.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      quarantinePlaneGeo.dispose();
      quarantinePlaneMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  const handleQuarantineClick = async () => {
    if (!selectedSample || !onQuarantineSample) return;
    setQuarantining(true);
    try {
      await onQuarantineSample(selectedSample.id);
    } finally {
      setQuarantining(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Interactive 3D Dataset Space"
        description={
          experimentName
            ? `Real-time 3D semantic projection for "${experimentName}". Samples are positioned by TF-IDF class structure and elevated by anomaly score.`
            : 'Load a dataset or select an experiment to explore individual samples in 3D feature space.'
        }
        actions={
          <div className="flex items-center gap-4 text-xs text-slate-400 font-mono tabular-nums">
            <span className="text-sky-400">Normal: {counts.normal}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">Suspicious: {counts.suspicious}</span>
            <span aria-hidden="true">·</span>
            <span className="text-violet-400">Quarantined: {counts.quarantined}</span>
            <span aria-hidden="true">·</span>
            <span className="text-red-400">Simulated Poison: {counts.simulated}</span>
          </div>
        }
      />

      {samples.length === 0 ? (
        <Panel className="p-10 text-center space-y-2">
          <p className="font-display text-base font-semibold text-white">No dataset samples loaded</p>
          <p className="text-sm text-slate-400">
            Upload a CSV/JSON corpus or load the demonstration benchmark in the Dataset Laboratory to populate the 3D explorer.
          </p>
        </Panel>
      ) : (
        <>
          {/* Unobstructed 3D Viewport with Collapsible Bottom Control Dock */}
          <div className="relative w-full h-[540px] rounded-xl border border-slate-800/90 bg-[#050b17] overflow-hidden">
            {webglUnavailable ? (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center">
                <p className="font-display text-base font-semibold text-white">
                  WebGL 3D Viewport Unavailable
                </p>
                <p className="mt-2 text-sm text-slate-400 max-w-md">
                  Your current environment does not expose a WebGL context. Use the tabular sample list below to inspect and quarantine individual records.
                </p>
              </div>
            ) : (
              <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
            )}

            {/* Minimal non-occluding top-left title & legend */}
            <div className="pointer-events-none absolute top-4 left-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
              <span className="font-medium text-white">
                Showing {filteredSamples.length} / {samples.length} nodes
              </span>
              <span className="text-slate-500">·</span>
              <span className="text-sky-400">Sky: Normal</span>
              <span className="text-amber-400">Amber: Flagged Anomaly</span>
              <span className="text-violet-400">Violet (Lower Plane): Quarantined</span>
              {revealSimulatedGroundTruth && (
                <span className="text-red-400">Crimson: Ground-Truth Simulation</span>
              )}
            </div>

            {/* Collapsible Bottom Control Dock (Zero Side-Panel Occlusion, Solid Backing) */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[95%] max-w-4xl flex flex-col items-center">
              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                className="mb-1.5 inline-flex items-center gap-1.5 rounded-t-md bg-[#0a1324] border border-slate-700/80 px-3 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
              </button>

              {!dockCollapsed && (
                <div className="w-full rounded-lg bg-[#081122] border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="relative w-full sm:w-52">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <FieldInput
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter ID, text, label..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>

                  <div className="flex items-center gap-1 bg-[#050b17] p-0.5 rounded-md border border-slate-800">
                    {(
                      [
                        ['all', 'All'],
                        ['normal', 'Normal'],
                        ['suspicious', 'Suspicious'],
                        ['quarantined', 'Quarantined'],
                        ['simulated_poison', 'Simulated'],
                      ] as const
                    ).map(([key, lbl]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStatusFilter(key)}
                        className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap ${
                          statusFilter === key
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        ['overview', 'Overview'],
                        ['anomaly', 'Anomalies'],
                        ['quarantine', 'Quarantine'],
                        ['top', 'Top-Down'],
                      ] as const
                    ).map(([preset, lbl]) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCameraPreset(preset)}
                        className={`px-2 py-1 text-xs rounded border transition-colors cursor-pointer whitespace-nowrap ${
                          cameraPreset === preset
                            ? 'border-cyan-500/60 text-cyan-300 bg-cyan-950/40'
                            : 'border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('all');
                        setSearchQuery('');
                        setCameraPreset('overview');
                      }}
                      title="Reset view"
                      className="p-1.5 rounded border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={revealSimulatedGroundTruth}
                      onChange={(e) => setRevealSimulatedGroundTruth(e.target.checked)}
                      className="accent-red-500"
                    />
                    Overlay Ground-Truth Simulation
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Dedicated Sample Information Panel Below Viewport */}
          <Panel className="p-5">
            {selectedSample ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="font-mono font-semibold text-cyan-400">
                      {selectedSample.id}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-300">
                      Label: <strong className="text-white">{selectedSample.label}</strong>
                    </span>
                    {selectedSample.originalLabel &&
                      selectedSample.originalLabel !== selectedSample.label && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-amber-400">
                            Original Label: {selectedSample.originalLabel}
                          </span>
                        </>
                      )}
                    <span className="text-slate-600">·</span>
                    <span className="font-mono text-xs text-slate-300">
                      Status: {selectedSample.status.toUpperCase()}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono text-xs text-slate-300">
                      Anomaly Score: {formatScore(selectedSample.anomalyScore)}
                    </span>
                  </div>
                  {onQuarantineSample && selectedSample.status !== 'quarantined' && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={handleQuarantineClick}
                      disabled={quarantining}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      {quarantining ? 'Quarantining...' : 'Quarantine Sample'}
                    </Button>
                  )}
                </div>

                <p className="text-sm text-slate-200 leading-relaxed font-mono bg-[#060c18] p-3.5 rounded-md border border-slate-800/80">
                  {selectedSample.text}
                </p>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
                  <span>
                    Flagged Algorithms:{' '}
                    <strong className="text-slate-200">
                      {selectedSample.flaggedAlgorithms?.length
                        ? selectedSample.flaggedAlgorithms.join(', ')
                        : 'None'}
                    </strong>
                  </span>
                  <span>
                    Controlled Simulation Marker:{' '}
                    <strong className={selectedSample.isSimulatedPoison ? 'text-red-400' : 'text-teal-400'}>
                      {selectedSample.isSimulatedPoison
                        ? `Confirmed Simulated Poison (${selectedSample.attackType ?? 'modified'})`
                        : 'Unmodified Original Sample'}
                    </strong>
                  </span>
                  {selectedSample.embedding3d && (
                    <span className="font-mono">
                      3D Coords: [{selectedSample.embedding3d.map((v) => v.toFixed(2)).join(', ')}]
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-sm text-slate-400 flex items-center justify-between">
                <span>
                  Click any node inside the 3D feature space to inspect its text, anomaly score, detection algorithms, and mitigation options.
                </span>
                {filteredSamples.length > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedSample(filteredSamples[0])}
                  >
                    Inspect First Visible Sample
                  </Button>
                )}
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

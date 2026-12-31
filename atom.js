// Bohr-style atom viewer. Usage: const v = new AtomViewer(canvas); v.show(protons, neutrons, shells); v.start();
class AtomViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa5a8, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(4, 6, 8);
    this.camera.add(sun);
    this.scene.add(this.camera);

    this.atom = new THREE.Group();
    this.scene.add(this.atom);
    this.sphere = new THREE.SphereGeometry(1, 24, 16);
    this.mat = {
      proton: new THREE.MeshStandardMaterial({ color: 0xd23f2a, roughness: 0.45 }),
      neutron: new THREE.MeshStandardMaterial({ color: 0x8d999d, roughness: 0.45 }),
      electron: new THREE.MeshStandardMaterial({ color: 0x1d4fa8, roughness: 0.35 }),
      ring: new THREE.MeshBasicMaterial({ color: 0x16262b, transparent: true, opacity: 0.35 }),
      ringOn: new THREE.MeshBasicMaterial({ color: 0x1d4fa8 }),
    };
    this.shells = [];
    this.playing = true;
    this.running = false;
    this.radius = 3;
    this.resetView();
    this.bindInput();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  show(protons, neutrons, shells) {
    for (const child of [...this.atom.children]) {
      this.atom.remove(child);
      child.traverse(o => {
        if (o.isInstancedMesh) o.dispose();
        else if (o.isMesh && o.geometry !== this.sphere) o.geometry.dispose();
      });
    }
    this.addNucleus(protons, neutrons);

    this.shells = shells.map((count, i) => {
      const r = 2.3 + i * 0.85;
      const tilt = new THREE.Group();
      tilt.rotation.set(Math.PI / 2 + 0.32 * Math.sin(i * 2.1 + 0.6), 0.32 * Math.cos(i * 2.1), 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 6, 128), this.mat.ring);
      const spin = new THREE.Group();
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2;
        const e = new THREE.Mesh(this.sphere, this.mat.electron);
        e.position.set(r * Math.cos(a), r * Math.sin(a), 0);
        e.scale.setScalar(0.13);
        spin.add(e);
      }
      tilt.add(ring, spin);
      this.atom.add(tilt);
      return { ring, spin, speed: 0.9 / (1 + i * 0.45) };
    });
    this.radius = 2.3 + (shells.length - 1) * 0.85 + 0.3;
    this.resetView();
  }

  addNucleus(protons, neutrons) {
    const total = protons + neutrons;
    const r = Math.min(0.42, 1.5 / Math.cbrt(total / 0.64));
    const points = AtomViewer.pack(total);
    // Shuffle (with a fixed seed, so an element always looks the same) to mix protons and neutrons.
    let seed = total;
    for (let i = total - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((seed / 2 ** 32) * (i + 1));
      [points[i], points[j]] = [points[j], points[i]];
    }
    const matrix = new THREE.Matrix4();
    const nucleus = new THREE.Group();
    let at = 0;
    for (const [count, material] of [[protons, this.mat.proton], [neutrons, this.mat.neutron]]) {
      if (!count) continue;
      const mesh = new THREE.InstancedMesh(this.sphere, material, count);
      for (let i = 0; i < count; i++) {
        const p = points[at++];
        matrix.makeScale(r, r, r).setPosition(p.x * r, p.y * r, p.z * r);
        mesh.setMatrixAt(i, matrix);
      }
      nucleus.add(mesh);
    }
    this.nucleus = nucleus;
    this.atom.add(nucleus);
  }

  // Positions for `n` touching unit spheres: start on a spiral ball, then pull inwards and push overlaps apart.
  static pack(n) {
    if (n === 1) return [new THREE.Vector3()];
    const R = Math.cbrt(n / 0.6);
    const pts = Array.from({ length: n }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / n;
      const a = i * 2.399963;
      const s = Math.sqrt(1 - y * y);
      const d = R * Math.cbrt(((i * 0.618034) % 1) || 0.5);
      return new THREE.Vector3(Math.cos(a) * s * d, y * d, Math.sin(a) * s * d);
    });
    const delta = new THREE.Vector3();
    for (let step = 0; step < 70; step++) {
      for (const p of pts) p.multiplyScalar(0.985);
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          delta.subVectors(pts[i], pts[j]);
          const d2 = delta.lengthSq();
          if (d2 >= 3.6 || d2 === 0) continue;
          const d = Math.sqrt(d2);
          delta.multiplyScalar((1.9 - d) / d / 2);
          pts[i].add(delta);
          pts[j].sub(delta);
        }
      }
    }
    const centre = pts.reduce((c, p) => c.add(p), new THREE.Vector3()).divideScalar(n);
    pts.forEach(p => p.sub(centre));
    return pts;
  }

  highlight(index) {
    this.shells.forEach((s, i) => {
      const on = i === index;
      s.ring.material = on ? this.mat.ringOn : this.mat.ring;
      s.spin.children.forEach(e => e.scale.setScalar(on ? 0.2 : 0.13));
    });
  }

  resetView() {
    this.atom.rotation.set(0.62, 0.3, 0);
    this.zoom = 1;
  }

  zoomBy(factor) {
    this.zoom = Math.min(4, Math.max(0.5, this.zoom * factor));
  }

  rotate(dx, dy) {
    this.atom.rotation.y += dx * 0.008;
    this.atom.rotation.x = Math.min(1.57, Math.max(-1.57, this.atom.rotation.x + dy * 0.008));
  }

  bindInput() {
    const c = this.canvas;
    const pointers = new Map();
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    c.addEventListener('pointerdown', e => {
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    c.addEventListener('pointermove', e => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      const before = pointers.size === 2 ? spread() : 0;
      if (pointers.size === 1) this.rotate(e.clientX - last.x, e.clientY - last.y);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (before) this.zoomBy(spread() / before);
    });
    for (const type of ['pointerup', 'pointercancel']) c.addEventListener(type, e => pointers.delete(e.pointerId));
    c.addEventListener('wheel', e => {
      e.preventDefault();
      this.zoomBy(Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    let last = performance.now();
    const frame = now => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (this.playing) {
        this.shells.forEach(s => { s.spin.rotation.z += s.speed * dt; });
        this.nucleus.rotation.y += 0.25 * dt;
      }
      // Fit the outermost shell to the shorter side of the canvas.
      const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * Math.min(1, this.camera.aspect);
      this.camera.position.z = (this.radius / Math.sin(Math.atan(half))) * 1.06 / this.zoom;
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  stop() { this.running = false; }
}

/* Ludo 3D renderer — three.js board, pieces and dice.
   Falls back silently: R3.ok === false means the 2D renderer keeps working. */
window.R3 = (function () {
  const SZ = 15;                    // board is 15x15 cells
  let ok = false, renderer, scene, camera, clock, host, cv, tex = null;
  let boardMesh, slab, pieceGroup, pieces = [], diceGroup = null, diceAnim = null;
  let glowSet = new Set();
  let markGroup = null;
  let glowRingGroup = null;
  let styleId = null, spriteImg = null, colOf = null, az = 0, azTarget = 0, fxRings = [];
  let px2 = 1;

  function canWebGL() {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }

  /* ---------- silhouette tracing ---------- */
  function trace(alpha, w, h) {
    const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && alpha[y * w + x] > 120;
    let sx = -1, sy = -1;
    for (let y = 0; y < h && sy < 0; y++) for (let x = 0; x < w; x++) if (at(x, y)) { sx = x; sy = y; break; }
    if (sx < 0) return null;
    const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const pts = []; let cx = sx, cy = sy, d = 6, guard = 0;
    do {
      pts.push([cx, cy]);
      let moved = false;
      for (let k = 0; k < 8; k++) {
        const nd = (d + 6 + k) % 8;
        const nx = cx + D[nd][0], ny = cy + D[nd][1];
        if (at(nx, ny)) { cx = nx; cy = ny; d = nd; moved = true; break; }
      }
      if (!moved) break;
    } while ((cx !== sx || cy !== sy) && ++guard < 40000);
    return pts;
  }
  function simplify(pts, tol) {
    if (!pts || pts.length < 8) return pts || [];
    const keep = [pts[0]], t2 = tol * tol;
    let last = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
      const dx = pts[i][0] - last[0], dy = pts[i][1] - last[1];
      if (dx * dx + dy * dy >= t2) { keep.push(pts[i]); last = pts[i]; }
    }
    return keep;
  }
  function shapeFromImage(img) {
    const n = 128;
    const c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, n, n);
    const data = g.getImageData(0, 0, n, n).data;
    const a = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) a[i] = data[i * 4 + 3];
    const pts = simplify(trace(a, n, n), 1.1);
    if (!pts || pts.length < 6) return null;
    const sh = new THREE.Shape();
    pts.forEach((p, i) => {
      const x = p[0] / n - 0.5, y = -(p[1] / n - 0.5);
      if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
    });
    sh.closePath();
    return sh;
  }

  /* ---------- scene ---------- */
  function rounded(w, r) {
    const s = new THREE.Shape(), h = w / 2;
    s.moveTo(-h + r, -h);
    s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r);
    s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h);
    s.lineTo(-h + r, h); s.quadraticCurveTo(-h, h, -h, h - r);
    s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h);
    return s;
  }

  function buildScene() {
    scene = new THREE.Scene();
    clock = new THREE.Clock();
    camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x2a2140, 1.15);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff3d8, 2.0);
    key.position.set(-7, 16, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const sc = key.shadow.camera;
    sc.left = -11; sc.right = 11; sc.top = 11; sc.bottom = -11; sc.near = 1; sc.far = 60;
    key.shadow.bias = -0.0012; key.shadow.radius = 3;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7ab8ff, 0.55);
    rim.position.set(9, 7, -12); scene.add(rim);

    // slab under the board (real thickness)
    const slabGeo = new THREE.ExtrudeGeometry(rounded(SZ + 0.9, 0.7), { depth: 0.85, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 6 });
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x2a1c4e, roughness: 0.32, metalness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd8a63c, roughness: 0.28, metalness: 0.85 });
    slab = new THREE.Mesh(slabGeo, [slabMat, goldMat]);
    slab.rotation.x = -Math.PI / 2;
    slab.position.y = -1.02;
    slab.receiveShadow = true; slab.castShadow = true;
    scene.add(slab);

    // board art plane
    boardMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(SZ, SZ),
      new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 })
    );
    boardMesh.rotation.x = -Math.PI / 2;
    boardMesh.position.y = 0.012;
    boardMesh.receiveShadow = true;
    scene.add(boardMesh);

    pieceGroup = new THREE.Group(); scene.add(pieceGroup);
    placeCamera();
  }

  const CORNERS = [[-7.5, 0, -7.5], [7.5, 0, -7.5], [7.5, 0, 7.5], [-7.5, 0, 7.5]];
  let camDist = 34, azLast = 999, camDirty = true;
  function setCamAt(dist) {
    const el = 50 * Math.PI / 180;
    const y = dist * Math.sin(el), r = dist * Math.cos(el);
    camera.position.set(Math.sin(az) * r, y, Math.cos(az) * r);
    camera.lookAt(0, 0, 0.2);
  }
  function placeCamera() {
    if (!camera.aspect || !isFinite(camera.aspect)) return;
    camera.clearViewOffset();
    const v = new THREE.Vector3();
    let fit = 1;
    for (let it = 0; it < 3; it++) {
      setCamAt(camDist * fit);
      camera.updateMatrixWorld();
      let mx = 0, my = 0;
      CORNERS.forEach(c => { v.set(c[0], c[1], c[2]).project(camera); mx = Math.max(mx, Math.abs(v.x)); my = Math.max(my, Math.abs(v.y)); });
      fit *= Math.max(mx, my) / 1.01;
    }
    setCamAt(camDist * fit);
    camera.updateMatrixWorld();
    // nudge the framing so the tilted board sits centred in the wrap
    let cy = 0, cx = 0;
    CORNERS.forEach(c => { v.set(c[0], c[1], c[2]).project(camera); cy += v.y / 4; cx += v.x / 4; });
    const w = renderer.domElement.width, h = renderer.domElement.height;
    camera.setViewOffset(w, h, -cx * w / 2, -cy * h / 2, w, h);
  }

  /* ---------- pieces ---------- */
  function buildPieces() {
    while (pieceGroup.children.length) {
      const m = pieceGroup.children.pop();
      m.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      pieceGroup.remove(m);
    }
    pieces = [];
    const shape = spriteImg ? shapeFromImage(spriteImg) : null;
    const texSprite = spriteImg ? new THREE.Texture(spriteImg) : null;
    if (texSprite) {
      texSprite.colorSpace = THREE.SRGBColorSpace;
      texSprite.offset.set(0.5, 0.5);
      texSprite.needsUpdate = true;
    }
    for (let p = 0; p < 4; p++) for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const bc = colOf ? colOf(p) : 0xffffff;
      const matP = new THREE.MeshStandardMaterial({ color: bc, roughness: 0.26, metalness: 0.2, emissive: bc, emissiveIntensity: 0.2 });
      const matW = new THREE.MeshStandardMaterial({ color: 0xfff6e0, roughness: 0.24, metalness: 0.12, emissive: 0xfff6e0, emissiveIntensity: 0.18 });
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.10, 30), matP); foot.position.y = 0.05;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.29, 0.34, 30), matP); body.position.y = 0.26;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.05, 30), matW); collar.position.y = 0.45;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 26, 18), matP); head.position.y = 0.59;
      const pawn = new THREE.Group();
      [foot, body, collar, head].forEach(m => { m.castShadow = true; m.receiveShadow = true; pawn.add(m); });
      pawn.position.y = 0.10;
      g.add(pawn);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.1, 30),
        new THREE.MeshStandardMaterial({ color: bc, emissive: bc, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.15 }));
      base.position.y = 0.045; base.receiveShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.515, 0.04, 8, 32),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4 }));
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.095;
      g.add(base); g.add(rim);
      const sh = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3 }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = 0.015; g.add(sh);
      g.userData = { p: p, i: i, mesh: pawn, shadow: sh, target: new THREE.Vector3(0, 0, 0), cur: new THREE.Vector3(0, 0, 0), shown: false, hop: 0, base: base, rim: rim };
      pieceGroup.add(g);
      pieces.push(g);
    }
    styleId = styleId;
  }

  /* ---------- dice ---------- */
  function pipTexture(v) {
    const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(s * 0.35, s * 0.3, s * 0.1, s * 0.5, s * 0.5, s * 0.75);
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(1, '#e6e9f2');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    const pos = {
      1: [[0.5, 0.5]], 2: [[0.28, 0.28], [0.72, 0.72]], 3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
      4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
      5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
      6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]]
    }[v];
    pos.forEach(([x, y]) => {
      const r = s * 0.085;
      const pg = g.createRadialGradient(x * s - r * 0.3, y * s - r * 0.3, r * 0.15, x * s, y * s, r);
      pg.addColorStop(0, '#ff5a5a'); pg.addColorStop(1, '#a4101a');
      g.fillStyle = pg; g.beginPath(); g.arc(x * s, y * s, r, 0, 7); g.fill();
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function buildDice() {
    const mats = [1, 6, 2, 5, 3, 4].map(v => new THREE.MeshStandardMaterial({ map: pipTexture(v), roughness: 0.22, metalness: 0.05 }));
    diceGroup = new THREE.Group();
    const cube = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), mats);
    cube.castShadow = true;
    diceGroup.add(cube);
    diceGroup.visible = false;
    diceGroup.userData.cube = cube;
    diceGroup.scale.setScalar(0.24);
    diceGroup.position.set(-1.9, 1.25, -12);
    camera.add(diceGroup);
    scene.add(camera);
  }
  const UPQ = {
    1: [0, 0, Math.PI / 2], 6: [0, 0, -Math.PI / 2], 2: [0, 0, 0], 5: [Math.PI, 0, 0],
    3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0]
  };

  /* ---------- public ---------- */
  function init(hostEl) {
    if (ok) return true;
    if (!window.THREE || !canWebGL()) return false;
    host = hostEl.parentElement;
    try {
      cv = document.createElement('canvas');
      cv.id = 'board3d';
      cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
      host.appendChild(cv);
      renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch (e) { return false; }
    buildScene(); buildDice();
    ok = true;
    resize();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(host);
    else window.addEventListener('resize', resize);
    loop();
    return true;
  }
  function resize() {
    if (!ok) return;
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    px2 = w; camDirty = true;
  }
  function setBoard(src) {
    if (!ok || !src) return;
    if (!tex) {
      tex = new THREE.CanvasTexture(src);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      boardMesh.material.map = tex;
      boardMesh.material.needsUpdate = true;
    } else tex.needsUpdate = true;
  }
  function setStyle(id, img, colorFn) {
    if (!ok) return;
    const same = (styleId === id) && (spriteImg === img);
    styleId = id; spriteImg = img; colOf = colorFn;
    if (!same) buildPieces();
  }
  function setSeat(q) {
    if (!ok) return;
    azTarget = q * Math.PI / 2;
  }
  function sync(list) {
    if (!ok) return;
    for (const it of list) {
      const g = pieces[it.p * 4 + it.i]; if (!g) continue;
      const tx = it.gx - SZ / 2, tz = it.gy - SZ / 2;
      if (g.userData.target.distanceToSquared(new THREE.Vector3(tx, 0, tz)) > 0.0004) g.userData.hopT = 1;
      g.userData.target.set(tx, 0, tz);
      g.userData.shown = !it.hidden;
      g.userData.hop = it.hop || 0;
      g.visible = !it.hidden;
      if (!g.userData.init) { g.userData.cur.copy(g.userData.target); g.userData.init = true; }
      if (it.flat) { g.userData.mesh.rotation.z = Math.PI / 2; g.userData.mesh.position.y = 0.12; }
      else { g.userData.mesh.rotation.z = 0; g.userData.mesh.position.y = 0.10; }
    }
  }
  function roll(value, done) {
    if (!ok || !diceGroup) { if (done) done(); return; }
    diceGroup.visible = false;
    const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
    const e = UPQ[value] || UPQ[1];
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], Math.random() * Math.PI * 2, e[2]));
    diceAnim = { t: 0, dur: 1.05, q0: q0, q1: q1, done: done, y0: 2.6 };
  }
  function fx(gx, gy, color) {
    if (!ok) return;
    const m = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.3, 26),
      new THREE.MeshBasicMaterial({ color: color || 0xffe08a, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(gx - SZ / 2, 0.05, gy - SZ / 2);
    scene.add(m); fxRings.push({ m: m, t: 0 });
  }
  function pick(clientX, clientY) {
    if (!ok) return null;
    const r = cv.getBoundingClientRect();
    const nx = ((clientX - r.left) / r.width) * 2 - 1;
    const ny = -(((clientY - r.top) / r.height) * 2 - 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera({ x: nx, y: ny }, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return [hit.x + SZ / 2, hit.z + SZ / 2];
  }
  let lastFrame = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (!ok || !renderer) return;
    const dt = Math.min(0.05, clock.getDelta());
    if (document.hidden) return;
    if (now - lastFrame < 30) return; lastFrame = now;
    az += (azTarget - az) * Math.min(1, dt * 6);
    if (camDirty || Math.abs(az - azLast) > 0.0008) { placeCamera(); azLast = az; camDirty = false; }
    const camQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, az, 0));
    for (const g of pieces) {
      const u = g.userData;
      u.cur.lerp(u.target, Math.min(1, dt * 16));
      g.position.copy(u.cur);
      if (u.hopT > 0) { u.hopT = Math.max(0, u.hopT - dt * 4.5); g.position.y = Math.sin((1 - u.hopT) * Math.PI) * 0.26; }
      u.mesh.quaternion.copy(camQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)));
      g.visible = u.shown;
    }
    if (diceAnim) {
      diceAnim.t += dt;
      const k = Math.min(1, diceAnim.t / diceAnim.dur);
      const e = 1 - Math.pow(1 - k, 3);
      const q = diceAnim.q0.clone().slerp(diceAnim.q1, e);
      const cube = diceGroup.userData.cube;
      cube.quaternion.copy(q);
      const hop = Math.abs(Math.sin(k * Math.PI * 2.2)) * (1 - k) * 2.2;
      diceGroup.position.set(-1.9, 1.25 + hop * 0.4, -12);
      if (k >= 1) { const d = diceAnim.done; diceAnim = null; setTimeout(() => { if (!diceAnim) diceGroup.visible = false; }, 900); if (d) setTimeout(d, 380); }
    }
    for (let i = fxRings.length - 1; i >= 0; i--) {
      const f = fxRings[i]; f.t += dt;
      const k = f.t / 0.7;
      f.m.scale.setScalar(1 + k * 2.6);
      f.m.material.opacity = Math.max(0, 0.95 * (1 - k));
      if (k >= 1) { scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); fxRings.splice(i, 1); }
    }
    const _t = performance.now() / 1000;
    if (markGroup) for (const m of markGroup.children) {
      const p = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(_t * 5));
      m.material.opacity = p; m.scale.setScalar(0.9 + 0.18 * p);
    }
    if (glowRingGroup) for (const m of glowRingGroup.children) {
      const p = 0.5 + 0.5 * Math.sin(_t * 6);
      m.material.opacity = 0.35 + 0.5 * p;
      m.scale.setScalar(0.92 + 0.3 * p);
    }
    for (let gi = 0; gi < pieces.length; gi++) {
      const g = pieces[gi]; if (!g || !g.userData.base) continue;
      const on = glowSet.has(gi);
      const k = on ? 0.5 + 0.55 * (0.5 + 0.5 * Math.sin(_t * 6)) : 0.45;
      g.userData.base.material.emissiveIntensity = k;
      if (g.userData.rim) g.userData.rim.material.emissiveIntensity = on ? 0.6 + 0.4 * Math.sin(_t * 6) : 0.35;
      if (g.userData.mesh) { const s = on ? 1.1 + 0.06 * Math.sin(_t * 6) : 1; g.userData.mesh.scale.setScalar(s); }
    }
    renderer.render(scene, camera);
  }

  return {
    get ok() { return ok; },
    init: init, setBoard: setBoard, setStyle: setStyle, setSeat: setSeat,
    sync: sync, roll: roll, pick: pick, fx: fx,
    glow: function (list) { glowSet = new Set((list || []).map(o => o.p * 4 + o.i)); },
    glowRings: function (list) {
      if (!ok) return;
      if (!glowRingGroup) { glowRingGroup = new THREE.Group(); scene.add(glowRingGroup); }
      while (glowRingGroup.children.length) { const m = glowRingGroup.children.pop(); if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); glowRingGroup.remove(m); }
      (list || []).forEach(o => {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.62, 30),
          new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(o.gx - SZ / 2, 0.13, o.gy - SZ / 2);
        glowRingGroup.add(m);
      });
    },
    marks: function (list) {
      if (!ok) return;
      if (!markGroup) { markGroup = new THREE.Group(); scene.add(markGroup); }
      while (markGroup.children.length) { const m = markGroup.children.pop(); if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); markGroup.remove(m); }
      (list || []).forEach(o => {
        const small = !!o.small;
        const m = new THREE.Mesh(new THREE.RingGeometry(small ? 0.12 : 0.24, small ? 0.26 : 0.44, 26),
          new THREE.MeshBasicMaterial({ color: small ? 0xc9ffe0 : 0x86ff9e, transparent: true, opacity: small ? 0.5 : 0.85, side: THREE.DoubleSide }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(o.gx - SZ / 2, 0.07, o.gy - SZ / 2);
        markGroup.add(m);
      });
    },
    project: function (gx, gy, hy) {
      const v = new THREE.Vector3(gx - SZ / 2, hy == null ? 0.45 : hy, gy - SZ / 2);
      v.project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return [r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height];
    },
    hideDice: function () { if (diceGroup) diceGroup.visible = false; }
  };
})();

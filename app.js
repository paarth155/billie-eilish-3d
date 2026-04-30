// ============================================
// BILLIE EILISH — IMMERSIVE 3D EXPERIENCE
// Scene-based cinematic navigation with Three.js
// ============================================

(function () {
    'use strict';

    // ─── STATE ───
    let currentScene = 0;
    const totalScenes = 5;
    let isTransitioning = false;
    let scrollAccum = 0;
    const SCROLL_THRESHOLD = 80;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let albumIndex = 0;

    // ─── DOM REFS ───
    const cursor = document.getElementById('cursor');
    const scenes = document.querySelectorAll('.scene');
    const navDots = document.querySelectorAll('.nav-dot');
    const counterEl = document.querySelector('.counter-current');
    const hint = document.getElementById('nav-hint');
    let cursorX = 0, cursorY = 0;

    // ═══════════════════════════════════
    //  THREE.JS — IMMERSIVE 3D BACKDROP
    // ═══════════════════════════════════

    const canvas = document.getElementById('three-canvas');
    const scene3D = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1000);
    cam.position.set(0, 0, 35);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

    // ── Particles ──
    const PC = 3000;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(PC * 3);
    const pSizes = new Float32Array(PC);
    const pPhases = new Float32Array(PC);

    for (let i = 0; i < PC; i++) {
        pPos[i * 3] = (Math.random() - 0.5) * 100;
        pPos[i * 3 + 1] = (Math.random() - 0.5) * 100;
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 60 - 10;
        pSizes[i] = Math.random() * 2.5 + 0.3;
        pPhases[i] = Math.random() * Math.PI * 2;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('size', new THREE.BufferAttribute(pSizes, 1));
    pGeo.setAttribute('phase', new THREE.BufferAttribute(pPhases, 1));

    const pMat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uMouse: { value: new THREE.Vector2() },
            uScene: { value: 0 },
            uTransition: { value: 0 },
        },
        vertexShader: `
            attribute float size;
            attribute float phase;
            uniform float uTime;
            uniform vec2 uMouse;
            uniform float uScene;
            uniform float uTransition;
            varying float vAlpha;
            varying float vScene;
            void main() {
                vec3 p = position;
                float t = uTime;
                
                // Scene-based motion patterns
                float s = uScene;
                // Scene 0: converging vortex
                if (s < 0.5) {
                    float angle = atan(p.y, p.x) + t * 0.2;
                    float dist = length(p.xy);
                    p.x += cos(angle + phase) * 0.3;
                    p.y += sin(angle + phase) * 0.3;
                    p.z += sin(t * 0.3 + phase) * 1.5;
                }
                // Scene 1: gentle float
                else if (s < 1.5) {
                    p.x += sin(t * 0.15 + phase) * 1.0;
                    p.y += cos(t * 0.12 + p.x * 0.03) * 0.8;
                    p.z += sin(t * 0.08 + phase * 2.0) * 0.5;
                }
                // Scene 2: wave pattern
                else if (s < 2.5) {
                    p.y += sin(p.x * 0.05 + t * 0.5) * 3.0;
                    p.x += cos(t * 0.1 + phase) * 0.5;
                }
                // Scene 3: explosion outward
                else if (s < 3.5) {
                    float dist = length(p.xyz);
                    p.xyz += normalize(p.xyz) * sin(t * 0.3 + phase) * 1.5;
                }
                // Scene 4: spiral upward
                else {
                    float angle = t * 0.15 + phase;
                    p.x += cos(angle) * 2.0;
                    p.y += sin(t * 0.2 + phase) * 1.0 + t * 0.05;
                    p.z += sin(angle) * 2.0;
                }
                
                // Mouse repulsion
                float dx = p.x - uMouse.x * 25.0;
                float dy = p.y - uMouse.y * 18.0;
                float md = sqrt(dx*dx + dy*dy);
                float inf = smoothstep(18.0, 0.0, md);
                p.x += dx * inf * 0.06;
                p.y += dy * inf * 0.06;
                
                // Transition burst
                p.xyz += normalize(p.xyz) * uTransition * 5.0;
                
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                gl_PointSize = size * (22.0 / -mv.z);
                gl_Position = projectionMatrix * mv;
                vAlpha = smoothstep(60.0, 8.0, -mv.z) * (0.3 + uTransition * 0.4);
                vScene = s;
            }
        `,
        fragmentShader: `
            varying float vAlpha;
            varying float vScene;
            void main() {
                float d = length(gl_PointCoord - 0.5);
                if (d > 0.5) discard;
                float a = smoothstep(0.5, 0.05, d) * vAlpha;
                // Subtle warm/cool shift per scene
                vec3 col = mix(vec3(1.0), vec3(0.85, 0.85, 0.9), vScene * 0.1);
                gl_FragColor = vec4(col, a);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });

    const particles = new THREE.Points(pGeo, pMat);
    scene3D.add(particles);

    // ── Wireframe Shapes ──
    const shapes = [];
    const shapeGrp = new THREE.Group();
    scene3D.add(shapeGrp);

    const geos = [
        new THREE.IcosahedronGeometry(1.8, 0),
        new THREE.OctahedronGeometry(1.6, 0),
        new THREE.TetrahedronGeometry(2, 0),
        new THREE.DodecahedronGeometry(1.5, 0),
        new THREE.TorusGeometry(1.3, 0.3, 6, 12),
    ];

    for (let i = 0; i < 14; i++) {
        const g = geos[i % geos.length];
        const m = new THREE.MeshBasicMaterial({
            color: 0xffffff, wireframe: true, transparent: true,
            opacity: 0.04 + Math.random() * 0.06,
        });
        const mesh = new THREE.Mesh(g, m);
        const s = 0.4 + Math.random() * 1.8;
        mesh.position.set((Math.random() - 0.5) * 70, (Math.random() - 0.5) * 70, (Math.random() - 0.5) * 30 - 15);
        mesh.scale.set(s, s, s);
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        shapes.push({
            mesh, baseY: mesh.position.y,
            rx: (Math.random() - 0.5) * 0.004,
            ry: (Math.random() - 0.5) * 0.004,
            fSpeed: 0.2 + Math.random() * 0.5,
            fAmp: 0.5 + Math.random() * 2,
        });
        shapeGrp.add(mesh);
    }

    // ── Text ring ──
    const ring = new THREE.Group();
    scene3D.add(ring);
    const rText = " BILLIE EILISH · INTO THE VOID · BILLIE EILISH · INTO THE VOID · ";
    for (let i = 0; i < rText.length; i++) {
        const angle = (i / rText.length) * Math.PI * 2;
        const c = document.createElement('canvas');
        c.width = 32; c.height = 32;
        const ctx = c.getContext('2d');
        ctx.fillStyle = 'white';
        ctx.font = '18px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rText[i], 16, 16);
        const tex = new THREE.CanvasTexture(c);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.1 }));
        sp.position.set(Math.cos(angle) * 18, Math.sin(angle) * 18, 0);
        sp.scale.set(1.1, 1.1, 1);
        ring.add(sp);
    }
    ring.position.z = -20;

    // ── Connection Lines ──
    const linePos = new Float32Array(150 * 6);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
    const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.03,
    }));
    scene3D.add(lines);

    // ── Animation Loop ──
    let time = 0;
    function animate() {
        requestAnimationFrame(animate);
        time += 0.016;

        mouse.x += (mouse.tx - mouse.x) * 0.04;
        mouse.y += (mouse.ty - mouse.y) * 0.04;

        pMat.uniforms.uTime.value = time;
        pMat.uniforms.uMouse.value.set(mouse.x, mouse.y);

        // Smooth scene uniform
        const targetScene = currentScene;
        pMat.uniforms.uScene.value += (targetScene - pMat.uniforms.uScene.value) * 0.03;

        // Shapes
        shapes.forEach(s => {
            s.mesh.rotation.x += s.rx;
            s.mesh.rotation.y += s.ry;
            s.mesh.position.y = s.baseY + Math.sin(time * s.fSpeed) * s.fAmp;
        });

        // Camera
        cam.position.x += (mouse.x * 4 - cam.position.x) * 0.015;
        cam.position.y += (mouse.y * 3 - cam.position.y) * 0.015;
        cam.lookAt(0, 0, 0);

        // Ring
        ring.rotation.z = time * 0.08;
        ring.rotation.x = Math.sin(time * 0.1) * 0.12;

        // Scene-based camera depth
        const targetZ = 35 - currentScene * 3;
        cam.position.z += (targetZ - cam.position.z) * 0.02;

        // Shape group rotation based on scene
        shapeGrp.rotation.y += 0.001;
        shapeGrp.rotation.x = Math.sin(time * 0.05) * 0.03;

        // Lines
        let li = 0;
        for (let i = 0; i < shapes.length && li < 150; i++) {
            for (let j = i + 1; j < shapes.length && li < 150; j++) {
                const a = shapes[i].mesh.position, b = shapes[j].mesh.position;
                if (a.distanceTo(b) < 22) {
                    const k = li * 6;
                    linePos[k] = a.x; linePos[k+1] = a.y; linePos[k+2] = a.z;
                    linePos[k+3] = b.x; linePos[k+4] = b.y; linePos[k+5] = b.z;
                    li++;
                }
            }
        }
        for (let i = li * 6; i < linePos.length; i++) linePos[i] = 0;
        lineGeo.attributes.position.needsUpdate = true;
        lineGeo.setDrawRange(0, li * 2);

        // Cursor
        if (cursor) cursor.style.transform = `translate(${cursorX}px, ${cursorY}px)`;

        renderer.render(scene3D, cam);
    }

    // ═══════════════════════════════════
    //  SCENE NAVIGATION
    // ═══════════════════════════════════

    function goToScene(index) {
        if (index === currentScene || isTransitioning || index < 0 || index >= totalScenes) return;
        isTransitioning = true;

        const leaving = scenes[currentScene];
        const entering = scenes[index];

        // Transition burst
        const burstTween = { v: 0 };
        gsapTo(burstTween, 0, 1, 0.3, v => pMat.uniforms.uTransition.value = v,
            () => gsapTo(burstTween, 1, 0, 0.6, v => pMat.uniforms.uTransition.value = v));

        // Leave current
        leaving.classList.remove('active');
        leaving.classList.add('leaving');

        setTimeout(() => {
            leaving.classList.remove('leaving');
            
            // Enter new
            currentScene = index;
            entering.classList.add('active', 'entering');
            updateNav();

            setTimeout(() => {
                entering.classList.remove('entering');
                isTransitioning = false;

                // Trigger scene-specific animations
                onSceneEnter(index);
            }, 900);
        }, 600);
    }

    // Simple tween helper (no GSAP dependency for this)
    function gsapTo(obj, from, to, duration, onUpdate, onComplete) {
        obj.v = from;
        const start = performance.now();
        const dur = duration * 1000;
        function tick(now) {
            const t = Math.min((now - start) / dur, 1);
            const ease = 1 - Math.pow(1 - t, 3);
            obj.v = from + (to - from) * ease;
            onUpdate(obj.v);
            if (t < 1) requestAnimationFrame(tick);
            else if (onComplete) onComplete();
        }
        requestAnimationFrame(tick);
    }

    function updateNav() {
        navDots.forEach((d, i) => d.classList.toggle('active', i === currentScene));
        if (counterEl) counterEl.textContent = String(currentScene + 1).padStart(2, '0');
        // Hide hint after first navigation
        if (hint && currentScene > 0) hint.style.opacity = '0';
    }

    function onSceneEnter(idx) {
        // Stats counter
        if (idx === 1) {
            document.querySelectorAll('.stat-num').forEach(el => {
                const target = parseInt(el.dataset.count);
                animateCount(el, 0, target, 1500);
            });
        }
        // Album card activation
        if (idx === 2) {
            setAlbum(0);
        }
    }

    function animateCount(el, from, to, duration) {
        const start = performance.now();
        function tick(now) {
            const t = Math.min((now - start) / duration, 1);
            el.textContent = Math.round(from + (to - from) * t);
            if (t < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
    }

    // ─── Scroll Navigation ───
    window.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (isTransitioning) return;
        scrollAccum += e.deltaY;
        if (Math.abs(scrollAccum) > SCROLL_THRESHOLD) {
            if (scrollAccum > 0) goToScene(currentScene + 1);
            else goToScene(currentScene - 1);
            scrollAccum = 0;
        }
    }, { passive: false });

    // ─── Keyboard Navigation ───
    window.addEventListener('keydown', (e) => {
        if (isTransitioning) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') goToScene(currentScene + 1);
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') goToScene(currentScene - 1);
    });

    // ─── Touch Navigation ───
    let touchStartY = 0;
    window.addEventListener('touchstart', (e) => { touchStartY = e.touches[0].clientY; });
    window.addEventListener('touchend', (e) => {
        const dy = touchStartY - e.changedTouches[0].clientY;
        if (Math.abs(dy) > 50) {
            if (dy > 0) goToScene(currentScene + 1);
            else goToScene(currentScene - 1);
        }
    });

    // ─── Nav Dots ───
    navDots.forEach(dot => {
        dot.addEventListener('click', () => {
            const target = parseInt(dot.dataset.scene);
            goToScene(target);
        });
    });

    // ─── Enter Button ───
    document.getElementById('enter-btn')?.addEventListener('click', () => goToScene(1));

    // ─── Mouse ───
    document.addEventListener('mousemove', (e) => {
        mouse.tx = (e.clientX / innerWidth) * 2 - 1;
        mouse.ty = -(e.clientY / innerHeight) * 2 + 1;
        cursorX = e.clientX;
        cursorY = e.clientY;
    });

    // Hover cursor
    document.querySelectorAll('a, button, .vision-item, .album-card, .float-img').forEach(el => {
        el.addEventListener('mouseenter', () => cursor?.classList.add('hovering'));
        el.addEventListener('mouseleave', () => cursor?.classList.remove('hovering'));
    });

    // ═══════════════════════════════════
    //  ALBUM CAROUSEL
    // ═══════════════════════════════════
    const albumCards = document.querySelectorAll('.album-card');
    const albumInds = document.querySelectorAll('.album-ind');

    function setAlbum(idx) {
        albumIndex = idx;
        albumCards.forEach((card, i) => {
            card.classList.remove('active', 'prev');
            if (i === idx) card.classList.add('active');
            else if (i < idx) card.classList.add('prev');
        });
        albumInds.forEach((ind, i) => ind.classList.toggle('active', i === idx));
    }

    document.getElementById('album-prev')?.addEventListener('click', () => {
        setAlbum((albumIndex - 1 + albumCards.length) % albumCards.length);
    });
    document.getElementById('album-next')?.addEventListener('click', () => {
        setAlbum((albumIndex + 1) % albumCards.length);
    });

    // ═══════════════════════════════════
    //  3D TILT ON GALLERY ITEMS
    // ═══════════════════════════════════
    document.querySelectorAll('[data-tilt]').forEach(el => {
        el.addEventListener('mousemove', (e) => {
            const r = el.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width - 0.5;
            const y = (e.clientY - r.top) / r.height - 0.5;
            el.style.transform = `perspective(600px) rotateY(${x * 12}deg) rotateX(${-y * 12}deg) scale(1.03)`;
        });
        el.addEventListener('mouseleave', () => {
            el.style.transform = '';
        });
        el.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
    });

    // ═══════════════════════════════════
    //  IMAGE VIEWER
    // ═══════════════════════════════════
    const viewer = document.getElementById('image-viewer');
    const viewerImg = document.getElementById('viewer-img');
    const viewerClose = document.getElementById('viewer-close');

    document.querySelectorAll('.vision-item').forEach(item => {
        item.addEventListener('click', () => {
            const src = item.querySelector('img')?.src;
            if (src && viewer && viewerImg) {
                viewerImg.src = src;
                viewer.classList.add('open');
            }
        });
    });
    viewerClose?.addEventListener('click', () => viewer?.classList.remove('open'));
    viewer?.addEventListener('click', (e) => {
        if (e.target === viewer) viewer.classList.remove('open');
    });

    // ═══════════════════════════════════
    //  PARALLAX ON FLOATING IMAGES
    // ═══════════════════════════════════
    function updateParallax() {
        document.querySelectorAll('[data-depth]').forEach(el => {
            const depth = parseFloat(el.dataset.depth);
            const x = mouse.x * depth * 30;
            const y = -mouse.y * depth * 20;
            el.style.transform = `translate(${x}px, ${y}px)`;
        });
        requestAnimationFrame(updateParallax);
    }
    updateParallax();

    // ═══════════════════════════════════
    //  RESIZE
    // ═══════════════════════════════════
    window.addEventListener('resize', () => {
        cam.aspect = innerWidth / innerHeight;
        cam.updateProjectionMatrix();
        renderer.setSize(innerWidth, innerHeight);
    });

    // ═══════════════════════════════════
    //  LOADER
    // ═══════════════════════════════════
    function init() {
        animate();
        setTimeout(() => {
            const loader = document.getElementById('loader');
            if (loader) loader.classList.add('hidden');
            // Activate first scene
            scenes[0].classList.add('active');
            updateNav();
        }, 2800);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

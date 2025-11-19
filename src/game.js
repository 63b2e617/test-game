// import * as THREE from 'three'; // Using global THREE for file:// support

// --- Game Constants ---
const GRAVITY = 26;
const JUMP_FORCE = 14;
const MOVE_SPEED = 12;
const AIR_CONTROL = 0.95; // Multiplier for air movement
const PLAYER_SIZE = 0.8;
const RESPAWN_Y = -10;

// --- State ---
let scene, camera, renderer;
let player;
let platforms = [];
let obstacles = [];
let keys = {};
let velocity = new THREE.Vector3();
let onGround = false;
let isGameActive = false;
let startTime = 0;
let level = 1;
let animationId;

// --- UI Elements ---
const uiContainer = document.getElementById('ui-container');
const titleScreen = document.getElementById('title-screen');
const gameUI = document.getElementById('game-ui');
const startBtn = document.getElementById('start-btn');
const levelEl = document.getElementById('level');
const timeEl = document.getElementById('time');
const messageEl = document.getElementById('message');

// --- Initialization ---
function init() {
    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a12);
    scene.fog = new THREE.FogExp2(0x0a0a12, 0.02);

    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 5, 10);

    // Renderer
    renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game-canvas'), antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    dirLight.shadow.camera.top = 30;
    dirLight.shadow.camera.bottom = -30;
    dirLight.shadow.camera.left = -30;
    dirLight.shadow.camera.right = 30;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);

    // Player
    const geometry = new THREE.BoxGeometry(PLAYER_SIZE, PLAYER_SIZE, PLAYER_SIZE);
    const material = new THREE.MeshStandardMaterial({
        color: 0x00f3ff,
        emissive: 0x00f3ff,
        emissiveIntensity: 0.5,
        roughness: 0.2,
        metalness: 0.8
    });
    player = new THREE.Mesh(geometry, material);
    player.castShadow = true;
    player.receiveShadow = true;
    scene.add(player);

    // Event Listeners
    window.addEventListener('resize', onWindowResize);
    document.addEventListener('keydown', (e) => keys[e.code] = true);
    document.addEventListener('keyup', (e) => keys[e.code] = false);
    startBtn.addEventListener('click', startGame);

    // Check for saved game
    if (localStorage.getItem('neonSkyLevel')) {
        startBtn.innerText = "RESUME GAME";
    }

    document.addEventListener('click', () => {
        if (isGameActive && document.pointerLockElement !== document.body) {
            document.body.requestPointerLock();
        }
    });

    // Initial Level Setup (Preview)
    createLevel(1);

    // Start Loop
    animate();
}

function createLevel(levelNum) {
    // Clear existing
    platforms.forEach(p => scene.remove(p));
    obstacles.forEach(o => scene.remove(o));
    platforms = [];
    obstacles = [];

    levelEl.innerText = levelNum;

    // Base Platform
    createPlatform(0, -1, 0, 5, 1, 5, 0xbc13fe);

    // Level Design
    if (levelNum === 1) {
        createPlatform(0, -1, -8, 3, 1, 3);
        createPlatform(0, 0, -15, 3, 1, 3);
        createPlatform(4, 1, -20, 3, 1, 3);
        createPlatform(8, 2, -20, 3, 1, 3);
        createPlatform(12, 3, -15, 3, 1, 3);
        createPlatform(12, 4, -8, 3, 1, 3);
        createPlatform(8, 5, -2, 3, 1, 3); // Goal area
        createGoal(8, 6.5, -2);
    } else if (levelNum === 2) {
        // Harder level (Easier version)
        createPlatform(0, -1, -8, 3, 1, 3);
        createPlatform(0, 0, -14, 3, 1, 3);
        createPlatform(-4, 1, -18, 3, 1, 3);
        createPlatform(-9, 2, -14, 3, 1, 3);
        createPlatform(-9, 3, -8, 3, 1, 3);
        createPlatform(-4, 4, -4, 3, 1, 3);
        createGoal(-4, 5.5, -4);
    } else if (levelNum === 3) {
        // Moving platforms level
        createPlatform(0, -1, -5, 3, 1, 3);

        // Moving platform 1
        const p1 = createPlatform(0, 0, -12, 3, 1, 3, 0xff00ff);
        p1.userData = {
            moving: true,
            axis: 'x',
            speed: 2,
            range: 4,
            startPos: p1.position.clone()
        };

        createPlatform(0, 0, -20, 3, 1, 3);

        // Moving platform 2
        const p2 = createPlatform(0, 1, -28, 2, 1, 2, 0xff00ff);
        p2.userData = {
            moving: true,
            axis: 'y',
            speed: 1.5,
            range: 3,
            startPos: p2.position.clone()
        };

        createGoal(0, 4, -35);
    } else {
        // Win state
        showMessage("YOU WIN!", true);
        isGameActive = false;
        localStorage.removeItem('neonSkyLevel'); // Clear save on win
        setTimeout(() => {
            location.reload();
        }, 3000);
    }

    // Reset Player
    player.position.set(0, 2, 0);
    velocity.set(0, 0, 0);
}

function createPlatform(x, y, z, w, h, d, color = 0x444444) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
        color: color,
        roughness: 0.1,
        metalness: 0.5
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Add neon edges
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 }));
    mesh.add(line);

    scene.add(mesh);
    platforms.push({ mesh, bounds: new THREE.Box3().setFromObject(mesh) });
    return mesh;
}

function createGoal(x, y, z) {
    const geo = new THREE.SphereGeometry(0.5);
    const mat = new THREE.MeshStandardMaterial({
        color: 0xffff00,
        emissive: 0xffff00,
        emissiveIntensity: 1
    });
    const goal = new THREE.Mesh(geo, mat);
    goal.position.set(x, y, z);
    scene.add(goal);

    // Add a light to the goal
    const light = new THREE.PointLight(0xffff00, 1, 5);
    goal.add(light);

    obstacles.push({ type: 'goal', mesh: goal, bounds: new THREE.Box3().setFromObject(goal) });
}

function startGame() {
    titleScreen.classList.add('hidden');
    gameUI.classList.remove('hidden');
    isGameActive = true;
    startTime = Date.now();
    isGameActive = true;
    startTime = Date.now();

    // Load saved level
    const savedLevel = localStorage.getItem('neonSkyLevel');
    if (savedLevel) {
        level = parseInt(savedLevel);
        if (isNaN(level) || level < 1) level = 1;
    } else {
        level = 1;
    }

    createLevel(level);

    // Lock pointer
    document.body.requestPointerLock();
}

function showMessage(text, persist = false) {
    messageEl.innerText = text;
    messageEl.classList.add('visible');
    messageEl.classList.remove('hidden');
    if (!persist) {
        setTimeout(() => {
            messageEl.classList.remove('visible');
            setTimeout(() => messageEl.classList.add('hidden'), 500);
        }, 2000);
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Physics & Logic ---
const clock = new THREE.Clock();

function updatePhysics(delta) {
    if (!isGameActive) return;

    // Movement Input
    const moveDir = new THREE.Vector3();
    if (keys['KeyW'] || keys['ArrowUp']) moveDir.z -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) moveDir.z += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) moveDir.x -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) moveDir.x += 1;

    // Camera relative movement
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    camDir.y = 0;
    camDir.normalize();

    const camRight = new THREE.Vector3();
    camRight.crossVectors(camDir, new THREE.Vector3(0, 1, 0));

    const finalMove = new THREE.Vector3();
    finalMove.addScaledVector(camDir, -moveDir.z);
    finalMove.addScaledVector(camRight, moveDir.x);
    finalMove.normalize();

    // Apply Movement
    const speed = onGround ? MOVE_SPEED : MOVE_SPEED * AIR_CONTROL;
    velocity.x += (finalMove.x * speed - velocity.x) * 10 * delta;
    velocity.z += (finalMove.z * speed - velocity.z) * 10 * delta;

    // Gravity
    velocity.y -= GRAVITY * delta;

    // Jump
    if (onGround && keys['Space']) {
        velocity.y = JUMP_FORCE;
        onGround = false;
    }

    // Apply Velocity
    player.position.x += velocity.x * delta;
    player.position.y += velocity.y * delta;
    player.position.z += velocity.z * delta;

    // Collision Detection
    checkCollisions();

    // Respawn
    if (player.position.y < RESPAWN_Y) {
        respawn();
    }

    // Update Timer
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    timeEl.innerText = elapsed;
}

function checkCollisions() {
    onGround = false;
    const playerBox = new THREE.Box3().setFromObject(player);

    // Platforms
    for (const platform of platforms) {
        if (playerBox.intersectsBox(platform.bounds)) {
            // Simple top collision logic
            // If player was above the platform before this frame (roughly), snap to top
            // This is a simplified check; for robust physics we'd check previous position
            const pMaxY = platform.bounds.max.y;
            if (player.position.y > pMaxY - 0.5 && velocity.y <= 0) {
                player.position.y = pMaxY + PLAYER_SIZE / 2;
                velocity.y = 0;
                onGround = true;
            }
        }
    }

    // Goals
    for (const obs of obstacles) {
        if (obs.type === 'goal' && playerBox.intersectsBox(obs.bounds)) {
            levelComplete();
        }
    }
}

function levelComplete() {
    level++;
    localStorage.setItem('neonSkyLevel', level); // Save progress
    showMessage("LEVEL COMPLETE!");
    createLevel(level);
}

function respawn() {
    player.position.set(0, 2, 0);
    velocity.set(0, 0, 0);
    showMessage("OOPS! TRY AGAIN");
}

function updateCamera() {
    if (!player) return;

    // Smooth follow
    const targetPos = player.position.clone();
    targetPos.y += 2;
    targetPos.z += 8;

    // Simple lerp for now, can be improved
    camera.position.lerp(targetPos, 0.1);
    camera.lookAt(player.position);
}

function animate() {
    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.1); // Cap delta to avoid glitches

    updatePhysics(delta);
    updateCamera();

    // Animate Goal & Moving Platforms
    const time = Date.now() * 0.001;

    platforms.forEach(p => {
        if (p.mesh.userData.moving) {
            const data = p.mesh.userData;
            const offset = Math.sin(time * data.speed) * data.range;

            if (data.axis === 'x') p.mesh.position.x = data.startPos.x + offset;
            if (data.axis === 'y') p.mesh.position.y = data.startPos.y + offset;
            if (data.axis === 'z') p.mesh.position.z = data.startPos.z + offset;

            p.bounds.setFromObject(p.mesh);

            // Move player if on this platform
            // This is tricky without robust physics, but for now we rely on the collision snap to keep player on top
            // Ideally we would add the platform's delta to the player's position
        }
    });

    obstacles.forEach(obs => {
        if (obs.type === 'goal') {
            obs.mesh.rotation.y += 2 * delta;
            obs.mesh.position.y += Math.sin(Date.now() * 0.005) * 0.01;
            obs.bounds.setFromObject(obs.mesh); // Update bounds for moving objects
        }
    });

    renderer.render(scene, camera);
}

init();

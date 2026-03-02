import * as THREE from 'three';
import gsap from 'gsap';
import './style.css';

const CONFIG = {
  laneWidth: 4,
  laneCount: 3,
  baseSpeed: 0.5,
  speed: 0.5,
  obstacleSpawnInterval: 1500, // ms
  powerUpSpawnInterval: 5000, // ms
  colors: {
    player: 0x00f2ff,
    obstacle: 0xff007a,
    road: 0x111111,
    lane: 0x333333,
    glow: 0x7000ff,
    missile: 0xffa500,
    laser: 0x00ff00,
    spikes: 0xcccccc,
    machinegun: 0xffff00,
    cannon: 0x444444,
    flamethrower: 0xff4400,
    bazooka: 0x556b2f,
    building: 0x1a1a1a,
    window: 0x00f2ff
  }
};

class Game {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });

    this.player = null;
    this.obstacles = [];
    this.powerUpItems = [];
    this.projectiles = [];
    this.buildings = [];
    this.powerUpQueue = []; // Max 2
    this.activeEffects = {
      laser: null,
      spikes: false,
      machinegun: false,
      flamethrower: null
    };

    this.score = 0;
    this.gameState = 'playing';
    this.currentLane = 1;
    this.targetPositionX = 0;
    this.gameMode = 'night'; // 'day' or 'night'
    this.lastModeSwapScore = 0;

    this.init();
    this.animate();
  }

  init() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x050505);
    document.getElementById('app').appendChild(this.renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(5, 10, 5);
    this.scene.add(directionalLight);

    const pointLight = new THREE.PointLight(CONFIG.colors.glow, 2, 20);
    this.scene.add(pointLight);
    this.glowLight = pointLight;

    // Fog for depth
    this.scene.fog = new THREE.FogExp2(0x050505, 0.015);

    // Directional light for 'Day' mode
    this.sunLight = new THREE.DirectionalLight(0xffffff, 0);
    this.sunLight.position.set(10, 20, 10);
    this.scene.add(this.sunLight);

    this.createRoad();
    this.createPlayer();
    this.initBuildings();

    this.camera.position.set(0, 6, 12);
    this.camera.lookAt(0, 0, -5);

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => this.onKeyPress(e));
    document.getElementById('restart-btn').addEventListener('click', () => this.restart());

    // Spawning
    this.spawnTimer = setInterval(() => {
      if (this.gameState === 'playing') this.spawnObstacle();
    }, CONFIG.obstacleSpawnInterval);

    this.powerUpTimer = setInterval(() => {
      if (this.gameState === 'playing') this.spawnPowerUp();
    }, CONFIG.powerUpSpawnInterval);
  }

  createRoad() {
    const roadWidth = CONFIG.laneWidth * CONFIG.laneCount;
    const roadHeight = 1000;

    // Road with Grid texture feel
    const roadGeo = new THREE.PlaneGeometry(roadWidth, roadHeight);
    const roadMat = new THREE.MeshStandardMaterial({
      color: CONFIG.colors.road,
      roughness: 0.1,
      metalness: 0.5
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.z = -roadHeight / 2 + 10;
    this.scene.add(road);

    // Side Borders (Glowing)
    const borderGeo = new THREE.BoxGeometry(0.5, 0.5, roadHeight);
    const borderMat = new THREE.MeshStandardMaterial({ color: CONFIG.colors.glow, emissive: CONFIG.colors.glow, emissiveIntensity: 2 });

    const leftBorder = new THREE.Mesh(borderGeo, borderMat);
    leftBorder.position.set(-roadWidth / 2 - 0.25, 0.25, -roadHeight / 2 + 10);
    this.scene.add(leftBorder);

    const rightBorder = new THREE.Mesh(borderGeo, borderMat);
    rightBorder.position.set(roadWidth / 2 + 0.25, 0.25, -roadHeight / 2 + 10);
    this.scene.add(rightBorder);

    for (let i = 1; i < CONFIG.laneCount; i++) {
      const x = (i * CONFIG.laneWidth) - (roadWidth / 2);
      const markerGeo = new THREE.PlaneGeometry(0.1, roadHeight);
      const markerMat = new THREE.MeshBasicMaterial({ color: CONFIG.colors.lane });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(x, 0.01, -roadHeight / 2 + 10);
      this.scene.add(marker);
    }
  }

  initBuildings() {
    for (let i = 0; i < 20; i++) {
      this.createBuilding(i * -20);
    }
  }

  createBuilding(zPos) {
    const isLeft = Math.random() > 0.5;
    const x = isLeft ? -15 - Math.random() * 10 : 15 + Math.random() * 10;
    const h = 10 + Math.random() * 30;
    const w = 5 + Math.random() * 5;
    const d = 5 + Math.random() * 5;

    const group = new THREE.Group();

    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({ color: CONFIG.colors.building });
    const b = new THREE.Mesh(geo, mat);
    b.position.y = h / 2;
    group.add(b);

    // Glowing Windows (simplified)
    const winGeo = new THREE.PlaneGeometry(0.5, 0.5);
    const winMat = new THREE.MeshBasicMaterial({
      color: CONFIG.colors.window,
      transparent: true,
      opacity: 1
    });

    for (let j = 0; j < 5; j++) {
      const win = new THREE.Mesh(winGeo, winMat);
      win.position.set(isLeft ? w / 2 + 0.01 : -w / 2 - 0.01, Math.random() * h, (Math.random() - 0.5) * d);
      if (!isLeft) win.rotation.y = Math.PI;
      group.add(win);
    }

    group.position.set(x, 0, zPos);
    this.scene.add(group);
    this.buildings.push(group);
  }

  createPlayer() {
    const group = new THREE.Group();
    const bodyGeo = new THREE.BoxGeometry(2, 0.8, 3.5);
    const bodyMat = new THREE.MeshStandardMaterial({ color: CONFIG.colors.player });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.5;
    group.add(body);

    const cockpitGeo = new THREE.BoxGeometry(1.4, 0.5, 1.5);
    const cockpitMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    const cockpit = new THREE.Mesh(cockpitGeo, cockpitMat);
    cockpit.position.set(0, 1.1, 0);
    group.add(cockpit);

    this.player = group;
    this.scene.add(this.player);
    this.updatePlayerPosition();
  }

  spawnObstacle() {
    const lane = Math.floor(Math.random() * CONFIG.laneCount);
    const x = (lane - 1) * CONFIG.laneWidth;
    const group = new THREE.Group();
    const bodyGeo = new THREE.BoxGeometry(2, 0.8, 3.5);
    const bodyMat = new THREE.MeshStandardMaterial({ color: CONFIG.colors.obstacle });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.5;
    group.add(body);
    group.position.set(x, 0, -100);
    this.scene.add(group);
    this.obstacles.push(group);
  }

  spawnPowerUp() {
    const types = ['missile', 'laser', 'spikes', 'machinegun', 'cannon', 'flamethrower', 'bazooka'];
    const type = types[Math.floor(Math.random() * types.length)];
    const lane = Math.floor(Math.random() * CONFIG.laneCount);
    const x = (lane - 1) * CONFIG.laneWidth;

    const geo = new THREE.OctahedronGeometry(1);
    const mat = new THREE.MeshStandardMaterial({
      color: CONFIG.colors[type] || 0xffffff,
      emissive: CONFIG.colors[type] || 0xffffff,
      emissiveIntensity: 0.5
    });
    const item = new THREE.Mesh(geo, mat);
    item.position.set(x, 1, -100);
    item.userData.type = type;
    this.scene.add(item);
    this.powerUpItems.push(item);
  }

  onKeyPress(e) {
    if (this.gameState !== 'playing') return;

    if (e.key === 'a' || e.key === 'ArrowLeft') {
      if (this.currentLane > 0) { this.currentLane--; this.updatePlayerPosition(); }
    } else if (e.key === 'd' || e.key === 'ArrowRight') {
      if (this.currentLane < CONFIG.laneCount - 1) { this.currentLane++; this.updatePlayerPosition(); }
    } else if (e.code === 'Space') {
      e.preventDefault(); // Prevent page scroll and button click
      this.usePrimaryPower();
    }
  }

  usePrimaryPower() {
    if (this.powerUpQueue.length === 0) return;
    const type = this.powerUpQueue.shift();
    if (type === 'missile') this.useMissile();
    else if (type === 'laser') this.useLaser();
    else if (type === 'spikes') this.useSpikes();
    else if (type === 'machinegun') this.useMachineGun();
    else if (type === 'cannon') this.useCannon();
    else if (type === 'flamethrower') this.useFlamethrower();
    else if (type === 'bazooka') this.useBazooka();
    this.updateInventoryUI();
  }

  useMissile() {
    const geo = new THREE.ConeGeometry(0.5, 2);
    const mat = new THREE.MeshBasicMaterial({ color: CONFIG.colors.missile });
    const missile = new THREE.Mesh(geo, mat);
    missile.rotation.x = -Math.PI / 2;
    missile.position.copy(this.player.position);
    missile.position.y = 1;
    this.scene.add(missile);
    this.projectiles.push({ mesh: missile, type: 'missile' });
  }

  useLaser() {
    if (this.activeEffects.laser) return;
    const geo = new THREE.CylinderGeometry(0.2, 0.2, 100);
    const mat = new THREE.MeshBasicMaterial({ color: CONFIG.colors.laser, transparent: true, opacity: 0.8 });
    const laser = new THREE.Mesh(geo, mat);
    laser.rotation.x = -Math.PI / 2;
    laser.position.z = -50;
    laser.position.y = 1;
    this.player.add(laser);
    this.activeEffects.laser = laser;

    setTimeout(() => {
      this.player.remove(laser);
      this.activeEffects.laser = null;
    }, 1000);
  }

  useSpikes() {
    if (this.activeEffects.spikes) return;
    this.activeEffects.spikes = true;

    const spikeGeo = new THREE.ConeGeometry(0.2, 0.8, 8);
    const spikeMat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
    const spikesGroup = new THREE.Group();

    for (let i = 0; i < 8; i++) {
      const spike = new THREE.Mesh(spikeGeo, spikeMat);
      const angle = (i / 8) * Math.PI * 2;
      spike.position.set(Math.cos(angle) * 1.2, 0.5, Math.sin(angle) * 1.8);
      spike.lookAt(spike.position.x * 2, 0.5, spike.position.z * 2);
      spike.rotateX(Math.PI / 2);
      spikesGroup.add(spike);
    }
    this.player.add(spikesGroup);

    setTimeout(() => {
      this.activeEffects.spikes = false;
      this.player.remove(spikesGroup);
    }, 5000);
  }

  useMachineGun() {
    if (this.activeEffects.machinegun) return;
    this.activeEffects.machinegun = true;
    let shots = 0;
    const interval = setInterval(() => {
      // Check if game is still running
      if (this.gameState !== 'playing') {
        clearInterval(interval);
        this.activeEffects.machinegun = false;
        return;
      }

      const geo = new THREE.BoxGeometry(0.2, 0.2, 0.8); // Slightly larger for better hit detection
      const mat = new THREE.MeshBasicMaterial({ color: CONFIG.colors.machinegun });
      const bullet = new THREE.Mesh(geo, mat);

      // Spawn at car's current position
      bullet.position.copy(this.player.position);
      bullet.position.x += (Math.random() - 0.5) * 1.5; // Random spread
      bullet.position.y = 1;
      bullet.position.z -= 1; // Start in front of car

      this.scene.add(bullet);
      this.projectiles.push({ mesh: bullet, type: 'machinegun', speed: 4 });

      shots++;
      if (shots > 40) { // Slightly more shots
        clearInterval(interval);
        this.activeEffects.machinegun = false;
      }
    }, 80); // Firing rate
  }

  useCannon() {
    const geo = new THREE.SphereGeometry(1.5, 16, 16);
    const mat = new THREE.MeshStandardMaterial({ color: CONFIG.colors.cannon, emissive: 0x222222 });
    const ball = new THREE.Mesh(geo, mat);
    ball.position.copy(this.player.position);
    ball.position.y = 1.5;
    this.scene.add(ball);
    this.projectiles.push({ mesh: ball, type: 'cannon', piercing: true });
  }

  useFlamethrower() {
    if (this.activeEffects.flamethrower) return;
    const geo = new THREE.ConeGeometry(2, 8, 8);
    const mat = new THREE.MeshBasicMaterial({ color: CONFIG.colors.flamethrower, transparent: true, opacity: 0.4 });
    const flame = new THREE.Mesh(geo, mat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = -4;
    flame.position.y = 1;
    this.player.add(flame);
    this.activeEffects.flamethrower = flame;

    setTimeout(() => {
      this.player.remove(flame);
      this.activeEffects.flamethrower = null;
    }, 2000);
  }

  useBazooka() {
    const geo = new THREE.CylinderGeometry(0.3, 0.3, 2, 8);
    const mat = new THREE.MeshStandardMaterial({ color: CONFIG.colors.bazooka });
    const rocket = new THREE.Mesh(geo, mat);
    rocket.rotation.x = -Math.PI / 2;
    rocket.position.copy(this.player.position);
    rocket.position.y = 1;
    this.scene.add(rocket);
    this.projectiles.push({ mesh: rocket, type: 'bazooka', speed: 3 });
  }

  updateInventoryUI() {
    const primarySlot = document.getElementById('pw-primary');
    const secondarySlot = document.getElementById('pw-secondary');
    const icons = {
      missile: '🚀', laser: '⚡', spikes: '⚙️',
      machinegun: '🔫', cannon: '💣', flamethrower: '🔥', bazooka: '🏹'
    };

    // Primary
    if (this.powerUpQueue[0]) {
      primarySlot.classList.remove('empty');
      primarySlot.querySelector('.icon').innerText = icons[this.powerUpQueue[0]];
    } else {
      primarySlot.classList.add('empty');
      primarySlot.querySelector('.icon').innerText = '';
    }

    // Secondary
    if (this.powerUpQueue[1]) {
      secondarySlot.classList.remove('empty');
      secondarySlot.querySelector('.icon').innerText = icons[this.powerUpQueue[1]];
    } else {
      secondarySlot.classList.add('empty');
      secondarySlot.querySelector('.icon').innerText = '';
    }
  }

  addPowerToQueue(type) {
    if (this.powerUpQueue.length < 2) {
      this.powerUpQueue.push(type);
    } else {
      this.powerUpQueue[1] = type;
    }
    this.updateInventoryUI();
  }

  updatePlayerPosition() {
    this.targetPositionX = (this.currentLane - 1) * CONFIG.laneWidth;
  }

  handleCollisions() {
    // Only use the car body for player hit detection, not the entire group (which includes laser)
    const carBody = this.player.children[0];
    const playerBox = new THREE.Box3().setFromObject(carBody);

    // Obstacles loop
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      const obsBox = new THREE.Box3().setFromObject(obs);

      // 1. Check Laser vs Obstacles (Highest Priority)
      if (this.activeEffects.laser) {
        const laserBox = new THREE.Box3().setFromObject(this.activeEffects.laser);
        if (laserBox.intersectsBox(obsBox)) {
          this.scene.remove(obs);
          this.obstacles.splice(i, 1);
          this.score += 20;
          continue; // Obstacle destroyed, skip player collision check
        }
      }

      // 1.1 Check Flamethrower
      if (this.activeEffects.flamethrower) {
        const flameBox = new THREE.Box3().setFromObject(this.activeEffects.flamethrower);
        if (flameBox.intersectsBox(obsBox)) {
          this.scene.remove(obs);
          this.obstacles.splice(i, 1);
          this.score += 15;
          continue;
        }
      }

      // 2. Check Player vs Obstacles
      if (playerBox.intersectsBox(obsBox)) {
        if (this.activeEffects.spikes) {
          this.scene.remove(obs);
          this.obstacles.splice(i, 1);
          this.score += 50;
        } else {
          this.gameOver();
          return;
        }
      }
    }

    // Powerups vs Player
    for (let i = this.powerUpItems.length - 1; i >= 0; i--) {
      const item = this.powerUpItems[i];
      const itemBox = new THREE.Box3().setFromObject(item);
      if (playerBox.intersectsBox(itemBox)) {
        this.addPowerToQueue(item.userData.type);
        this.scene.remove(item);
        this.powerUpItems.splice(i, 1);
      }
    }

    // Projectiles vs Obstacles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      const projBox = new THREE.Box3().setFromObject(proj.mesh);

      for (let j = this.obstacles.length - 1; j >= 0; j--) {
        const obs = this.obstacles[j];
        if (projBox.intersectsBox(new THREE.Box3().setFromObject(obs))) {
          this.scene.remove(obs);
          this.obstacles.splice(j, 1);
          this.score += 30;

          if (!proj.piercing) {
            this.scene.remove(proj.mesh);
            this.projectiles.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    if (this.gameState !== 'playing') return;

    this.player.position.x += (this.targetPositionX - this.player.position.x) * 0.15;
    this.glowLight.position.set(this.player.position.x, 2, 0);

    // Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.mesh.position.z -= (p.speed || 2);
      if (p.mesh.position.z < -150) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update Obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.position.z += CONFIG.speed;
      if (obs.position.z > 20) {
        this.scene.remove(obs);
        this.obstacles.splice(i, 1);
        this.score += 10;
        document.getElementById('score').innerText = Math.floor(this.score);
      }
    }

    // Update Powerup Items
    for (let i = this.powerUpItems.length - 1; i >= 0; i--) {
      const item = this.powerUpItems[i];
      item.position.z += CONFIG.speed;
      item.rotation.y += 0.05;
      if (item.position.z > 20) {
        this.scene.remove(item);
        this.powerUpItems.splice(i, 1);
      }
    }

    // Update Buildings
    for (let i = this.buildings.length - 1; i >= 0; i--) {
      const b = this.buildings[i];
      b.position.z += CONFIG.speed;
      if (b.position.z > 20) {
        this.scene.remove(b);
        this.buildings.splice(i, 1);
        this.createBuilding(-200);
      }
    }

    this.handleCollisions();
    this.updateCycle();

    // Increase speed for every 100 score
    CONFIG.speed = CONFIG.baseSpeed + (Math.floor(this.score / 100) * 0.05);

    this.renderer.render(this.scene, this.camera);
  }

  updateCycle() {
    // Swap mode every 500 score
    const currentInterval = Math.floor(this.score / 500);
    const targetMode = currentInterval % 2 === 0 ? 'night' : 'day';

    if (this.gameMode !== targetMode) {
      this.gameMode = targetMode;
      this.transitionMode(targetMode);
    }
  }

  transitionMode(mode) {
    const isDay = mode === 'day';

    const targetParams = {
      bgColor: isDay ? 0x87ceeb : 0x050505,
      sunIntensity: isDay ? 1.5 : 0,
      ambientIntensity: isDay ? 1.0 : 0.5,
      fogDensity: isDay ? 0.005 : 0.015
    };

    // Animate Sunlight
    gsap.to(this.sunLight, {
      intensity: targetParams.sunIntensity,
      duration: 3,
      ease: "power2.inOut"
    });

    // Animate Ambient Light
    this.scene.children.forEach(child => {
      if (child instanceof THREE.AmbientLight) {
        gsap.to(child, {
          intensity: targetParams.ambientIntensity,
          duration: 3,
          ease: "power2.inOut"
        });
      }
    });

    // Animate Fog and Background Color
    const currentColor = new THREE.Color(this.renderer.getClearColor(new THREE.Color()));
    const targetColor = new THREE.Color(targetParams.bgColor);

    gsap.to(currentColor, {
      r: targetColor.r,
      g: targetColor.g,
      b: targetColor.b,
      duration: 3,
      onUpdate: () => {
        this.renderer.setClearColor(currentColor);
        this.scene.fog.color.set(currentColor);
      }
    });

    // Animate Fog Density
    gsap.to(this.scene.fog, {
      density: targetParams.fogDensity,
      duration: 3
    });

    // Update building window visibility
    this.buildings.forEach(b => {
      b.children.forEach(child => {
        if (child instanceof THREE.Mesh && child.geometry instanceof THREE.PlaneGeometry) {
          gsap.to(child.material, {
            opacity: isDay ? 0 : 1,
            duration: 2,
            onStart: () => {
              if (!isDay) child.visible = true;
            },
            onComplete: () => {
              if (isDay) child.visible = false;
            }
          });
        }
      });
    });
  }

  gameOver() {
    this.gameState = 'gameOver';
    document.getElementById('game-over').classList.add('visible');
    document.getElementById('final-score').innerText = Math.floor(this.score);
  }

  restart() {
    this.gameState = 'playing';
    this.score = 0;
    this.powerUpQueue = [];
    this.updateInventoryUI();
    this.obstacles.forEach(o => this.scene.remove(o));
    this.powerUpItems.forEach(i => this.scene.remove(i));
    this.projectiles.forEach(p => this.scene.remove(p.mesh));
    this.buildings.forEach(b => this.scene.remove(b));
    this.obstacles = [];
    this.powerUpItems = [];
    this.projectiles = [];
    this.buildings = [];
    this.initBuildings();
    this.gameMode = 'night';
    this.transitionMode('night');
    this.currentLane = 1;
    this.updatePlayerPosition();
    this.player.position.x = this.targetPositionX;
    document.getElementById('game-over').classList.remove('visible');
    document.getElementById('score').innerText = '0';
    if (document.activeElement) document.activeElement.blur();
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}

new Game();

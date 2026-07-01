/* ----------------------------------------------------
   SYNTHRIDER GAME ENGINE
   ---------------------------------------------------- */

class GameEngine {
    constructor() {
        this.canvas = null;
        this.ctx = null;
        
        // Game state
        this.state = 'menu'; // menu, playing, gameover
        this.gameMode = 'classic'; // classic, zen
        
        // Settings & Upgrades (loaded from App/Storage)
        this.upgrades = {
            shield: 1,      // 1-5 levels
            magnet: 0,      // 0-5 levels
            multiplier: 1,  // 1-5 levels
            skin: 0         // 0-2 unlocked skins
        };
        this.screenShakeEnabled = true;

        // Player specs
        this.player = {
            lane: 1,         // 0 (left), 1 (middle), 2 (right)
            targetX: 0,      // Target X coordinate
            currentX: 0,     // Interpolated X coordinate
            y: 0,            // Y position on screen (calculated)
            polarity: 'cyan', // cyan or magenta
            shield: 100,
            maxShield: 100,
            width: 50,
            height: 40,
            visualTilt: 0,   // ship banking angle
            skin: 0          // active skin
        };

        // Score & Economy
        this.score = 0;
        this.combo = 1;
        this.comboProgress = 0; // 0 to 100 to level up combo
        this.comboMaxProgress = 100;
        this.credits = 0;
        this.creditsEarnedThisRun = 0;
        
        // 3D Perspective Configurations
        this.horizonY = 0;
        this.roadWidthAtBottom = 0;
        this.roadWidthAtHorizon = 0;
        this.centerX = 0;
        
        // Parallax Background
        this.stars = [];
        this.mountains = [];
        this.gridLines = [];
        this.sunRadius = 90;
        this.gridOffset = 0;
        this.baseSpeed = 0.5; // Base scroll speed
        this.speed = 0.5;     // Active speed (accelerates with BPM)

        // Game Entities (nodes, gates, mines)
        this.entities = [];
        this.particles = [];
        this.floatingTexts = [];
        
        // Audio sync tracking
        this.lastStep = -1;
        
        // Screen Shake
        this.shakeAmount = 0;
        this.shakeDecay = 0.9;
        
        // Time tracking
        this.lastTime = 0;
        
        // Input state
        this.keys = {};
        
        // Target canvas resolution
        this.dpi = 1;
    }

    /**
     * Bind canvas and input listeners
     */
    init(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        
        this.setupDimensions();
        this.generateStars();
        this.generateMountains();
        this.generateGridLines();
        
        // Bind window events
        window.addEventListener('resize', () => this.setupDimensions());
        
        // Bind keyboard events
        window.addEventListener('keydown', (e) => this.handleKeyDown(e));
        window.addEventListener('keyup', (e) => this.handleKeyUp(e));

        // Start game loop
        requestAnimationFrame((t) => this.loop(t));
    }

    setupDimensions() {
        this.dpi = window.devicePixelRatio || 1;
        const rect = this.canvas.getBoundingClientRect();
        
        this.canvas.width = rect.width * this.dpi;
        this.canvas.height = rect.height * this.dpi;
        this.ctx.scale(this.dpi, this.dpi);
        
        const w = rect.width;
        const h = rect.height;
        
        // 3D perspective reference points
        this.horizonY = h * 0.42;
        this.roadWidthAtBottom = w * 0.75;
        this.roadWidthAtHorizon = w * 0.05;
        this.centerX = w / 2;
        
        this.player.y = h * 0.88;
        
        // Re-scale player sizes
        this.player.width = Math.min(w * 0.08, 60);
        this.player.height = this.player.width * 0.75;
    }

    generateStars() {
        this.stars = [];
        for (let i = 0; i < 80; i++) {
            this.stars.push({
                x: Math.random(),
                y: Math.random() * 0.42, // sky only
                size: Math.random() * 1.5 + 0.5,
                alpha: Math.random() * 0.7 + 0.3
            });
        }
    }

    generateMountains() {
        this.mountains = [];
        // Create layered glowing mountains
        // Layer 1 (Back, darker)
        this.mountains.push({
            peaks: [
                { x: 0.1, h: 80 }, { x: 0.25, h: 140 }, { x: 0.4, h: 70 },
                { x: 0.6, h: 90 }, { x: 0.75, h: 160 }, { x: 0.9, h: 70 }
            ],
            color: 'rgba(255, 0, 127, 0.12)',
            strokeColor: 'rgba(255, 0, 127, 0.25)',
            parallaxSpeed: 0.08
        });
        
        // Layer 2 (Front, brighter)
        this.mountains.push({
            peaks: [
                { x: 0.0, h: 50 }, { x: 0.15, h: 100 }, { x: 0.3, h: 60 },
                { x: 0.5, h: 110 }, { x: 0.7, h: 50 }, { x: 0.85, h: 120 }, { x: 1.0, h: 60 }
            ],
            color: 'rgba(0, 240, 255, 0.08)',
            strokeColor: 'rgba(0, 240, 255, 0.35)',
            parallaxSpeed: 0.18
        });
    }

    generateGridLines() {
        this.gridLines = [];
        // Create 8 horizontal lines with relative Z values (0 to 1)
        for (let i = 0; i < 9; i++) {
            this.gridLines.push({
                z: i / 8
            });
        }
    }

    /**
     * Input Listeners
     */
    handleKeyDown(e) {
        this.keys[e.code] = true;

        if (this.state !== 'playing') return;

        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
            this.movePlayer(-1);
        }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') {
            this.movePlayer(1);
        }
        if (e.code === 'Space') {
            e.preventDefault(); // Stop page scrolling
            this.togglePolarity();
        }
    }

    handleKeyUp(e) {
        this.keys[e.code] = false;
    }

    movePlayer(direction) {
        // Change lane: 0 (left), 1 (middle), 2 (right)
        const prevLane = this.player.lane;
        this.player.lane = Math.max(0, Math.min(2, this.player.lane + direction));
        
        if (prevLane !== this.player.lane) {
            // Calculate roll tilt animation (brief roll effect when changing lanes)
            this.player.visualTilt = direction * 0.25;
        }
    }

    togglePolarity() {
        this.player.polarity = this.player.polarity === 'cyan' ? 'magenta' : 'cyan';
        
        // Trigger SFX
        if (window.gameAudio) {
            window.gameAudio.playSFX('shift');
        }

        // Spawn polarity shift ripple particles around ship
        const w = this.canvas.width / this.dpi;
        const color = this.player.polarity === 'cyan' ? '#00f0ff' : '#ff007f';
        
        for (let i = 0; i < 20; i++) {
            const angle = (i / 20) * Math.PI * 2;
            const speed = Math.random() * 4 + 3;
            this.particles.push({
                x: this.player.currentX,
                y: this.player.y - this.player.height / 2,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: Math.random() * 3 + 2,
                color: color,
                alpha: 1,
                decay: 0.94
            });
        }
    }

    /**
     * Set up upgrades on session load/update
     */
    applyUpgrades(upgradesData) {
        this.upgrades = { ...this.upgrades, ...upgradesData };
        
        // Apply shield stats
        // Level 1: 100, Level 2: 120, Level 3: 140, Level 4: 160, Level 5: 180
        this.player.maxShield = 100 + (this.upgrades.shield - 1) * 20;
        this.player.shield = this.player.maxShield;

        // Apply skin
        this.player.skin = this.upgrades.skin;
    }

    /**
     * Trigger a run state
     */
    startRun(mode) {
        this.gameMode = mode;
        this.score = 0;
        this.combo = 1;
        this.comboProgress = 0;
        this.creditsEarnedThisRun = 0;
        
        // Reset shield
        this.player.shield = this.player.maxShield;
        this.player.lane = 1;
        this.player.currentX = this.centerX;
        
        // Clear entities
        this.entities = [];
        this.particles = [];
        this.floatingTexts = [];
        this.lastStep = -1;
        this.speed = this.baseSpeed;
        
        this.state = 'playing';
        
        if (window.gameAudio) {
            window.gameAudio.setComboLevel(1);
            window.gameAudio.start();
        }
    }

    /**
     * End run and save results
     */
    endRun() {
        this.state = 'gameover';
        if (window.gameAudio) {
            window.gameAudio.stop();
            window.gameAudio.playSFX('gameover');
        }
        
        // Dispatch run stats back to App coordinator
        if (window.appCoordinator) {
            window.appCoordinator.onRunCompleted({
                score: Math.floor(this.score),
                maxCombo: this.combo,
                credits: Math.floor(this.creditsEarnedThisRun)
            });
        }
    }

    triggerShake(amount) {
        if (this.screenShakeEnabled) {
            this.shakeAmount = amount;
        }
    }

    /* ----------------------------------------------------
       3D PERSPECTIVE MATH PROJECTOR
       ---------------------------------------------------- */

    /**
     * Projects 3D road coordinates into 2D screen pixels.
     * @param {number} laneOffset - Horizontal position relative to center (-1: Left, 0: Center, 1: Right)
     * @param {number} z - Depth coordinate (0: Horizon, 1: Player/Screen Bottom)
     */
    project(laneOffset, z) {
        const w = this.canvas.width / this.dpi;
        const h = this.canvas.height / this.dpi;

        // Perspective curve: square of z makes objects accelerate as they approach
        const curvedZ = Math.pow(z, 2.2);
        
        const y = this.horizonY + curvedZ * (h - this.horizonY);
        
        // Width of the road at this depth
        const roadWidth = this.roadWidthAtHorizon + curvedZ * (this.roadWidthAtBottom - this.roadWidthAtHorizon);
        
        // Center of the lane: divide road width into lanes
        // Lanes offsets: left: -1, middle: 0, right: 1
        // We divide by 3.2 to leave a border margin on road edges
        const x = this.centerX + laneOffset * (roadWidth / 3.1);
        
        // Relative size scaling
        const sizeScale = 0.05 + curvedZ * 0.95;

        return { x, y, scale: sizeScale, roadWidth };
    }

    /* ----------------------------------------------------
       ENTITIES SYSTEM (SPAWNING & PHYSICS)
       ---------------------------------------------------- */

    spawnEntity(step) {
        // Spawning occurs based on step beats (sixteenth notes)
        // Ensure we spawn only once per unique step
        if (step === this.lastStep) return;
        this.lastStep = step;

        // Collectibles spawn frequently, obstacles spawn on main beats
        const spawnLane = Math.floor(Math.random() * 3); // 0, 1, 2
        const laneOffset = spawnLane - 1; // -1 (Left), 0 (Center), 1 (Right)

        // 1. Color Barriers (Gates) - Spawns on quarter beats (step 0, 4, 8, 12)
        // Gates are a test of matching polarity
        if (step % 8 === 0 && Math.random() < 0.35 && this.gameMode === 'classic') {
            const polarity = Math.random() < 0.5 ? 'cyan' : 'magenta';
            this.entities.push({
                id: Math.random(),
                type: 'barrier',
                lane: spawnLane,
                laneOffset: laneOffset,
                z: 0.01,
                polarity: polarity,
                collected: false
            });
            return;
        }

        // 2. Spike Mines - Dodging challenge
        if (step % 4 === 2 && Math.random() < 0.22 && this.gameMode === 'classic') {
            this.entities.push({
                id: Math.random(),
                type: 'mine',
                lane: spawnLane,
                laneOffset: laneOffset,
                z: 0.01,
                collected: false
            });
            return;
        }

        // 3. Energy Nodes - Collect matching color (spawn most steps)
        if (step % 2 === 0 && Math.random() < 0.55) {
            const polarity = Math.random() < 0.5 ? 'cyan' : 'magenta';
            this.entities.push({
                id: Math.random(),
                type: 'node',
                lane: spawnLane,
                laneOffset: laneOffset,
                z: 0.01,
                polarity: polarity,
                collected: false
            });
        }
    }

    updateEntities(dt) {
        const w = this.canvas.width / this.dpi;
        
        // Speed scales with the current synthesizer BPM
        const currentBPM = window.gameAudio ? window.gameAudio.getTempo() : 112;
        this.speed = this.baseSpeed * (currentBPM / 112) * (1 + (this.score / 200000)); // slow speedup based on score

        for (let i = this.entities.length - 1; i >= 0; i--) {
            const ent = this.entities[i];
            
            // Move object forward
            ent.z += this.speed * dt * 0.9;
            
            // Gravity Magnet Pull Upgrade:
            // If magnet is unlocked and active: pulls matching nodes in adjacent lanes
            if (this.upgrades.magnet > 0 && ent.type === 'node' && ent.polarity === this.player.polarity && !ent.collected) {
                // Pull range: z between 0.6 and 0.95
                if (ent.z > 0.65 && ent.z < 0.92) {
                    const targetLane = this.player.lane;
                    const magnetStrength = 0.03 * this.upgrades.magnet;
                    
                    // Pull laneOffset towards player's lane offset
                    const playerOffset = targetLane - 1;
                    ent.laneOffset += (playerOffset - ent.laneOffset) * magnetStrength * (dt * 60);
                }
            }

            // Check collision when object hits player's Z plane
            // Player is positioned at z = 0.90 to 0.95
            if (ent.z >= 0.88 && ent.z <= 0.94 && !ent.collected) {
                // Check if entity lane offset matches player active lane
                const playerOffset = this.player.lane - 1;
                const hitWidth = 0.35; // margin of error for collision tolerance
                
                if (Math.abs(ent.laneOffset - playerOffset) < hitWidth) {
                    this.handleCollision(ent);
                }
            }

            // Remove entities that flew past the screen
            if (ent.z > 1.1) {
                this.entities.splice(i, 1);
            }
        }
    }

    handleCollision(ent) {
        ent.collected = true;
        const screenX = this.player.currentX;
        const screenY = this.player.y - this.player.height / 2;

        if (ent.type === 'node') {
            const isMatch = ent.polarity === this.player.polarity;
            
            if (isMatch) {
                // Matching Node Collected!
                const points = 10 * this.combo;
                this.score += points;
                
                // Credit calculations: earn credits on collection based on upgrades
                const credMultiplier = 1 + (this.upgrades.multiplier - 1) * 0.25;
                const creditEarn = Math.random() < 0.15 ? 1 * credMultiplier : 0;
                this.creditsEarnedThisRun += creditEarn;
                
                // Audio chime
                if (window.gameAudio) {
                    window.gameAudio.playSFX('collect');
                }

                // Grow combo
                this.comboProgress += 10;
                if (this.comboProgress >= this.comboMaxProgress) {
                    this.comboProgress = 0;
                    this.combo = Math.min(10, this.combo + 1);
                    if (window.gameAudio) {
                        window.gameAudio.setComboLevel(this.combo);
                    }
                    this.triggerComboAlert(`COMBO x${this.combo} SYNCED!`, '#ff007f');
                }

                // Add floating score text
                this.floatingTexts.push({
                    x: screenX,
                    y: screenY - 20,
                    text: `+${points}`,
                    color: '#00f0ff',
                    alpha: 1,
                    scale: 1,
                    vy: -2
                });

                // Spawn cool circular splash particles
                this.spawnParticles(screenX, screenY, '#00f0ff', 12);
            } else {
                // Wrong Polarity Node hit!
                if (this.gameMode === 'classic') {
                    const dmg = 8;
                    this.damagePlayer(dmg);
                    this.resetCombo();
                    
                    this.floatingTexts.push({
                        x: screenX,
                        y: screenY - 20,
                        text: 'PHASE CLASH',
                        color: '#ff3344',
                        alpha: 1,
                        scale: 1,
                        vy: -1.5
                    });
                    
                    this.spawnParticles(screenX, screenY, '#ff3344', 8);
                } else {
                    // Zen mode: just clear combo but no damage
                    this.resetCombo();
                    this.spawnParticles(screenX, screenY, '#ff007f', 6);
                }
            }
        } else if (ent.type === 'barrier') {
            const isMatch = ent.polarity === this.player.polarity;
            
            if (isMatch) {
                // Pass through gate safely
                const points = 50 * this.combo;
                this.score += points;
                
                // Grow combo even more
                this.comboProgress = Math.min(this.comboMaxProgress - 1, this.comboProgress + 25);
                
                if (window.gameAudio) {
                    window.gameAudio.playSFX('collect');
                }

                this.floatingTexts.push({
                    x: screenX,
                    y: screenY - 20,
                    text: 'BARRIER CLEARED',
                    color: '#00f0ff',
                    alpha: 1,
                    scale: 1.2,
                    vy: -2.5
                });
                
                this.spawnParticles(screenX, screenY, '#00f0ff', 16);
            } else {
                // Hit gate! Major damage
                const dmg = 35;
                this.damagePlayer(dmg);
                this.resetCombo();
                this.triggerShake(12);

                this.floatingTexts.push({
                    x: screenX,
                    y: screenY - 25,
                    text: 'SHIELD RUPTURE!',
                    color: '#ff3344',
                    alpha: 1,
                    scale: 1.4,
                    vy: -1
                });

                this.spawnParticles(screenX, screenY, '#ff3344', 25);
            }
        } else if (ent.type === 'mine') {
            // Hit obstacle mine! Major physical damage
            const dmg = 25;
            this.damagePlayer(dmg);
            this.resetCombo();
            this.triggerShake(9);

            this.floatingTexts.push({
                x: screenX,
                y: screenY - 25,
                text: 'CORE IMPACT!',
                color: '#ff9d00',
                alpha: 1,
                scale: 1.3,
                vy: -1
            });

            this.spawnParticles(screenX, screenY, '#ff9d00', 20);
        }
    }

    damagePlayer(amount) {
        if (this.gameMode === 'zen') return;

        this.player.shield = Math.max(0, this.player.shield - amount);
        
        if (window.gameAudio) {
            window.gameAudio.playSFX('damage');
        }

        if (this.player.shield <= 0) {
            this.endRun();
        }
    }

    resetCombo() {
        this.combo = 1;
        this.comboProgress = 0;
        if (window.gameAudio) {
            window.gameAudio.setComboLevel(1);
        }
    }

    triggerComboAlert(text, color) {
        const el = document.getElementById('combo-alert');
        if (el) {
            el.innerText = text;
            el.style.color = color;
            el.style.textShadow = `0 0 10px ${color}`;
            el.classList.add('show');
            
            setTimeout(() => {
                el.classList.remove('show');
            }, 1200);
        }
    }

    /* ----------------------------------------------------
       PARTICLES & TEXT ANIMATIONS
       ---------------------------------------------------- */

    spawnParticles(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 6 + 2;
            this.particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 1, // drift slightly up
                size: Math.random() * 4 + 1.5,
                color: color,
                alpha: 1.0,
                decay: Math.random() * 0.05 + 0.92
            });
        }
    }

    updateParticles(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            
            p.x += p.vx * (dt * 60);
            p.y += p.vy * (dt * 60);
            p.alpha *= p.decay;
            
            if (p.alpha < 0.05) {
                this.particles.splice(i, 1);
            }
        }
    }

    updateFloatingTexts(dt) {
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const t = this.floatingTexts[i];
            
            t.y += t.vy * (dt * 60);
            t.alpha -= 0.015 * (dt * 60);
            t.scale += 0.005 * (dt * 60);
            
            if (t.alpha <= 0) {
                this.floatingTexts.splice(i, 1);
            }
        }
    }

    /* ----------------------------------------------------
       GAME LOOP & PHYSICS TIMING
       ---------------------------------------------------- */

    loop(timestamp) {
        if (!this.lastTime) this.lastTime = timestamp;
        let dt = (timestamp - this.lastTime) / 1000;
        
        // Cap dt to avoid mega-jumps in background tabs
        if (dt > 0.1) dt = 0.1;
        
        this.lastTime = timestamp;

        this.update(dt);
        this.render();

        requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
        const w = this.canvas.width / this.dpi;

        // 1. Update background movements (runs even on Main Menu for nice live visuals!)
        // Parallax stars
        this.stars.forEach(star => {
            star.alpha = Math.max(0.3, Math.min(1.0, star.alpha + (Math.random() - 0.5) * 0.1));
        });

        // Grid lines scroll
        const scrollAmt = this.speed * dt * 0.4;
        this.gridOffset = (this.gridOffset + scrollAmt) % 1;

        // Apply screen shake decay
        if (this.shakeAmount > 0) {
            this.shakeAmount *= this.shakeDecay;
            if (this.shakeAmount < 0.1) this.shakeAmount = 0;
        }

        // 2. Gameplay state updates
        if (this.state === 'playing') {
            // Player movement interpolation
            // Left lane = centerX - laneOffset
            // Middle lane = centerX
            // Right lane = centerX + laneOffset
            // We use the 3D projected point at depth z=0.92 for player positioning width
            const projHorizon = this.project(1, 0.92);
            const playerLaneWidth = projHorizon.x - this.centerX;

            const targetOffset = this.player.lane - 1; // -1, 0, 1
            this.player.targetX = this.centerX + targetOffset * playerLaneWidth;
            
            // Smoothly glide towards target X
            this.player.currentX += (this.player.targetX - this.player.currentX) * 0.22 * (dt * 60);
            
            // Recover roll tilt
            this.player.visualTilt += (0 - this.player.visualTilt) * 0.15 * (dt * 60);

            // Audio synchronization loop: check for step beats
            if (window.gameAudio && window.gameAudio.isPlaying) {
                this.spawnEntity(window.gameAudio.currentStep);
                
                // Gradually speed up music & grid velocity
                window.gameAudio.increaseTempo(0.003 * dt);
            }

            // Update entities, particles and text
            this.updateEntities(dt);
            this.updateParticles(dt);
            this.updateFloatingTexts(dt);

            // Thruster particle exhaust tail
            const pColor = this.player.polarity === 'cyan' ? '#00f0ff' : '#ff007f';
            this.particles.push({
                x: this.player.currentX + (Math.random() - 0.5) * 8,
                y: this.player.y + 10,
                vx: (Math.random() - 0.5) * 2,
                vy: Math.random() * 4 + 4, // blow backwards
                size: Math.random() * 3 + 1,
                color: pColor,
                alpha: 0.8,
                decay: 0.9
            });
        } else {
            // Just update particles if on menu
            this.updateParticles(dt);
        }
    }

    /* ----------------------------------------------------
       CANVAS RENDERING PIPELINE
       ---------------------------------------------------- */

    render() {
        const w = this.canvas.width / this.dpi;
        const h = this.canvas.height / this.dpi;
        
        this.ctx.clearRect(0, 0, w, h);
        this.ctx.save();
        
        // Apply Screen Shake if active
        if (this.shakeAmount > 0) {
            const dx = (Math.random() - 0.5) * this.shakeAmount;
            const dy = (Math.random() - 0.5) * this.shakeAmount;
            this.ctx.translate(dx, dy);
        }

        // Draw sky background gradient
        const skyGrad = this.ctx.createLinearGradient(0, 0, 0, this.horizonY);
        skyGrad.addColorStop(0, '#040308');
        skyGrad.addColorStop(0.5, '#0e0821');
        skyGrad.addColorStop(1, '#1b0f33');
        this.ctx.fillStyle = skyGrad;
        this.ctx.fillRect(0, 0, w, this.horizonY);

        // Draw space stars
        this.stars.forEach(star => {
            this.ctx.fillStyle = `rgba(255, 255, 255, ${star.alpha})`;
            this.ctx.fillRect(star.x * w, star.y * this.horizonY, star.size, star.size);
        });

        // Get Audio Analyser Pulse levels
        let bassPulse = 0;
        if (window.gameAudio && window.gameAudio.isPlaying) {
            const freqData = window.gameAudio.getFrequencyData();
            if (freqData) {
                // Avg of lowest 4 buckets
                bassPulse = (freqData[0] + freqData[1] + freqData[2] + freqData[3]) / (4 * 255);
            }
        }

        // Draw Retro Glowing Sun at horizon center
        this.drawRetroSun(bassPulse);

        // Draw Parallax Mountains
        this.drawMountains();

        // Draw ground (cyber road plane)
        const groundGrad = this.ctx.createLinearGradient(0, this.horizonY, 0, h);
        groundGrad.addColorStop(0, '#0d071a');
        groundGrad.addColorStop(0.4, '#07050d');
        groundGrad.addColorStop(1, '#020105');
        this.ctx.fillStyle = groundGrad;
        this.ctx.fillRect(0, this.horizonY, w, h - this.horizonY);

        // Draw 3D Grid Road
        this.drawGridRoad(bassPulse);

        // Draw Entities (collectible spheres, walls, spikes)
        this.drawEntities();

        // Draw Particle FX
        this.drawParticles();

        // Draw Player Ship (only if playing or gameover)
        if (this.state === 'playing' || this.state === 'gameover') {
            this.drawPlayerShip(bassPulse);
        }

        // Draw Floating texts
        this.drawFloatingTexts();

        this.ctx.restore();
    }

    drawRetroSun(pulse) {
        const w = this.canvas.width / this.dpi;
        const sunX = this.centerX;
        const sunY = this.horizonY + 10;
        
        // Sun pulses dynamically in size with the bass music
        const activeRadius = this.sunRadius * (1.0 + pulse * 0.12);
        
        this.ctx.save();
        
        // Sun radial glow shadow
        this.ctx.shadowBlur = 40 + pulse * 30;
        this.ctx.shadowColor = '#ff6c00';
        
        // Sun vertical gradient fill
        const sunGrad = this.ctx.createLinearGradient(0, sunY - activeRadius, 0, sunY);
        sunGrad.addColorStop(0, '#ffff00');  // Yellow top
        sunGrad.addColorStop(0.5, '#ff8000'); // Orange mid
        sunGrad.addColorStop(1, '#ff0055');   // Neon Pink base
        
        this.ctx.fillStyle = sunGrad;
        this.ctx.beginPath();
        this.ctx.arc(sunX, sunY, activeRadius, Math.PI, 0); // half circle above horizon
        this.ctx.fill();
        
        // Draw retro horizontal sliced grid lines in sun
        this.ctx.shadowBlur = 0; // disable shadow for cuts
        this.ctx.strokeStyle = '#0e0821'; // matching sky horizon color
        
        // Slices get thicker as they go down
        const lineCount = 12;
        for (let i = 1; i < lineCount; i++) {
            const hPct = i / lineCount;
            const sliceY = sunY - activeRadius * hPct;
            
            this.ctx.lineWidth = 1 + hPct * 6; // widening slit
            this.ctx.beginPath();
            this.ctx.moveTo(sunX - activeRadius, sliceY);
            this.ctx.lineTo(sunX + activeRadius, sliceY);
            this.ctx.stroke();
        }
        
        this.ctx.restore();
    }

    drawMountains() {
        const w = this.canvas.width / this.dpi;
        const h = this.canvas.height / this.dpi;

        // Draw each mountain layer
        this.mountains.forEach((layer) => {
            this.ctx.save();
            this.ctx.fillStyle = layer.color;
            this.ctx.strokeStyle = layer.strokeColor;
            this.ctx.lineWidth = 1.5;
            
            // Neon mountain outer glow
            this.ctx.shadowBlur = 8;
            this.ctx.shadowColor = layer.strokeColor;

            this.ctx.beginPath();
            this.ctx.moveTo(0, this.horizonY);

            layer.peaks.forEach((peak, idx) => {
                const peakX = peak.x * w;
                const peakY = this.horizonY - peak.h;
                this.ctx.lineTo(peakX, peakY);
            });

            this.ctx.lineTo(w, this.horizonY);
            this.ctx.closePath();
            this.ctx.fill();
            this.ctx.stroke();
            this.ctx.restore();
        });
    }

    drawGridRoad(pulse) {
        const w = this.canvas.width / this.dpi;
        const h = this.canvas.height / this.dpi;
        
        this.ctx.save();
        
        // Road edges
        const leftEdgeBottom = this.centerX - this.roadWidthAtBottom / 2;
        const rightEdgeBottom = this.centerX + this.roadWidthAtBottom / 2;
        const leftEdgeHorizon = this.centerX - this.roadWidthAtHorizon / 2;
        const rightEdgeHorizon = this.centerX + this.roadWidthAtHorizon / 2;
        
        // Fill road lane backdrop
        this.ctx.fillStyle = 'rgba(13, 7, 26, 0.4)';
        this.ctx.beginPath();
        this.ctx.moveTo(leftEdgeHorizon, this.horizonY);
        this.ctx.lineTo(rightEdgeHorizon, this.horizonY);
        this.ctx.lineTo(rightEdgeBottom, h);
        this.ctx.lineTo(leftEdgeBottom, h);
        this.ctx.closePath();
        this.ctx.fill();

        // Draw road boundary rails
        this.ctx.strokeStyle = '#ff007f';
        this.ctx.shadowBlur = 10 + pulse * 8;
        this.ctx.shadowColor = '#ff007f';
        this.ctx.lineWidth = 2.5;

        // Left Boundary
        this.ctx.beginPath();
        this.ctx.moveTo(leftEdgeHorizon, this.horizonY);
        this.ctx.lineTo(leftEdgeBottom, h);
        this.ctx.stroke();

        // Right Boundary
        this.ctx.beginPath();
        this.ctx.moveTo(rightEdgeHorizon, this.horizonY);
        this.ctx.lineTo(rightEdgeBottom, h);
        this.ctx.stroke();

        // Draw Lane dividers (dashed/glowing lines separating left, middle, right lanes)
        this.ctx.strokeStyle = '#00f0ff';
        this.ctx.shadowColor = '#00f0ff';
        this.ctx.lineWidth = 1.5;

        // Left/Middle Lane border (-0.33)
        // Middle/Right Lane border (0.33)
        const dividers = [-0.33, 0.33];
        dividers.forEach((divOffset) => {
            this.ctx.beginPath();
            
            // Project divisions at depth points (draw dashed segmented line)
            for (let i = 0; i < 20; i++) {
                const z1 = i / 20;
                const z2 = (i + 0.4) / 20;
                
                // Add scroll offset to animate lane separators
                const oz1 = (z1 + this.gridOffset * 0.05) % 1.0;
                const oz2 = (z2 + this.gridOffset * 0.05) % 1.0;
                
                const pt1 = this.project(divOffset, oz1);
                const pt2 = this.project(divOffset, oz2);
                
                // Skip if lines wrap over horizon
                if (oz2 < oz1) continue;

                this.ctx.moveTo(pt1.x, pt1.y);
                this.ctx.lineTo(pt2.x, pt2.y);
            }
            this.ctx.stroke();
        });

        // 3D Horizontal scrolling grid lines
        this.ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
        this.ctx.lineWidth = 1;
        this.ctx.shadowBlur = 0; // disable heavy glows for speed

        this.gridLines.forEach((line) => {
            // Apply infinite scroll offset
            let activeZ = (line.z + this.gridOffset) % 1.0;
            
            // Horizontal line height
            const projectedHorizon = this.project(0, activeZ);
            
            // Width of the road boundary at this depth
            const lineHalfW = projectedHorizon.roadWidth / 2;
            
            this.ctx.strokeStyle = `rgba(0, 240, 255, ${Math.max(0, activeZ * 0.65)})`;
            this.ctx.lineWidth = 0.5 + activeZ * 2; // lines get thicker as they approach

            this.ctx.beginPath();
            this.ctx.moveTo(this.centerX - lineHalfW, projectedHorizon.y);
            this.ctx.lineTo(this.centerX + lineHalfW, projectedHorizon.y);
            this.ctx.stroke();
        });

        this.ctx.restore();
    }

    drawEntities() {
        this.entities.forEach((ent) => {
            if (ent.collected) return;
            
            // Calculate screen coordinates
            const pt = this.project(ent.laneOffset, ent.z);
            const size = 25 * pt.scale;
            
            this.ctx.save();
            
            const color = ent.polarity === 'cyan' ? '#00f0ff' : '#ff007f';

            if (ent.type === 'node') {
                // Draw Glowing Energy Spheres
                this.ctx.shadowBlur = 12 * pt.scale + 2;
                this.ctx.shadowColor = color;
                
                // Inner core gradient
                const grad = this.ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, size);
                grad.addColorStop(0, '#ffffff');
                grad.addColorStop(0.3, color);
                grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                
                this.ctx.fillStyle = grad;
                this.ctx.beginPath();
                this.ctx.arc(pt.x, pt.y, size, 0, Math.PI * 2);
                this.ctx.fill();

                // Rotating satellite neon orbit ring
                this.ctx.strokeStyle = color;
                this.ctx.lineWidth = 1.5 * pt.scale;
                this.ctx.beginPath();
                
                // Oval projection to simulate inclination
                const activeTime = Date.now() / 250;
                this.ctx.ellipse(pt.x, pt.y, size * 1.5, size * 0.4, activeTime, 0, Math.PI * 2);
                this.ctx.stroke();

            } else if (ent.type === 'barrier') {
                // Draw Horizontal Color Gateway/Barriers
                this.ctx.shadowBlur = 15 * pt.scale;
                this.ctx.shadowColor = color;
                
                const gateWidth = pt.roadWidth / 3.4;
                const gateHeight = 45 * pt.scale;
                
                // Draw gate base arches
                this.ctx.strokeStyle = color;
                this.ctx.lineWidth = 2 * pt.scale;
                
                // Left pillar
                this.ctx.beginPath();
                this.ctx.moveTo(pt.x - gateWidth / 2, pt.y);
                this.ctx.lineTo(pt.x - gateWidth / 2, pt.y - gateHeight);
                this.ctx.stroke();

                // Right pillar
                this.ctx.beginPath();
                this.ctx.moveTo(pt.x + gateWidth / 2, pt.y);
                this.ctx.lineTo(pt.x + gateWidth / 2, pt.y - gateHeight);
                this.ctx.stroke();
                
                // Semi-transparent laser grid shield filling
                this.ctx.fillStyle = ent.polarity === 'cyan' ? 'rgba(0, 240, 255, 0.25)' : 'rgba(255, 0, 127, 0.25)';
                this.ctx.fillRect(pt.x - gateWidth / 2, pt.y - gateHeight, gateWidth, gateHeight);
                
                // Glowing horizontal crossbar
                this.ctx.strokeStyle = '#ffffff';
                this.ctx.lineWidth = 3 * pt.scale;
                this.ctx.beginPath();
                this.ctx.moveTo(pt.x - gateWidth / 2, pt.y - gateHeight);
                this.ctx.lineTo(pt.x + gateWidth / 2, pt.y - gateHeight);
                this.ctx.stroke();
                
                // Laser scanline details
                this.ctx.strokeStyle = color;
                this.ctx.lineWidth = 1 * pt.scale;
                this.ctx.beginPath();
                for (let j = 1; j < 5; j++) {
                    const lineY = pt.y - (gateHeight * j) / 5;
                    this.ctx.moveTo(pt.x - gateWidth / 2, lineY);
                    this.ctx.lineTo(pt.x + gateWidth / 2, lineY);
                }
                this.ctx.stroke();

            } else if (ent.type === 'mine') {
                // Draw Dark Spiked Mine Obstacles
                const mineColor = '#ff6200';
                this.ctx.shadowBlur = 10 * pt.scale;
                this.ctx.shadowColor = mineColor;
                
                // Draw Spikes
                this.ctx.strokeStyle = mineColor;
                this.ctx.lineWidth = 2 * pt.scale;
                
                const spikeLength = size * 1.5;
                const spikeCount = 8;
                for (let s = 0; s < spikeCount; s++) {
                    const angle = (s / spikeCount) * Math.PI * 2 + (Date.now() / 500);
                    this.ctx.beginPath();
                    this.ctx.moveTo(pt.x, pt.y);
                    this.ctx.lineTo(pt.x + Math.cos(angle) * spikeLength, pt.y + Math.sin(angle) * spikeLength);
                    this.ctx.stroke();
                }

                // Core shell body
                this.ctx.fillStyle = '#171328';
                this.ctx.strokeStyle = mineColor;
                this.ctx.lineWidth = 2.5 * pt.scale;
                
                this.ctx.beginPath();
                this.ctx.arc(pt.x, pt.y, size * 0.9, 0, Math.PI * 2);
                this.ctx.fill();
                this.ctx.stroke();

                // Pulsing hot red core center
                const pulseScale = 0.5 + Math.sin(Date.now() / 100) * 0.25;
                this.ctx.fillStyle = '#ff003c';
                this.ctx.beginPath();
                this.ctx.arc(pt.x, pt.y, size * 0.45 * pulseScale, 0, Math.PI * 2);
                this.ctx.fill();
            }
            
            this.ctx.restore();
        });
    }

    drawParticles() {
        this.particles.forEach((p) => {
            this.ctx.save();
            this.ctx.fillStyle = p.color;
            this.ctx.globalAlpha = p.alpha;
            
            // Particle glowing edge shadow
            this.ctx.shadowBlur = p.size * 2;
            this.ctx.shadowColor = p.color;

            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
        });
    }

    drawPlayerShip(pulse) {
        const x = this.player.currentX;
        const y = this.player.y;
        const w = this.player.width;
        const h = this.player.height;
        
        const color = this.player.polarity === 'cyan' ? '#00f0ff' : '#ff007f';
        
        this.ctx.save();
        
        // Ship banking rotation
        this.ctx.translate(x, y);
        this.ctx.rotate(this.player.visualTilt);
        
        // Jet thruster bloom shake
        const bloom = 15 + pulse * 20;
        this.ctx.shadowBlur = bloom;
        this.ctx.shadowColor = color;
        
        // Color presets based on chosen skin index
        let fillStyle = 'rgba(23, 19, 40, 0.85)';
        let strokeStyle = color;
        let lineWidth = 2.5;

        // Skins custom designs
        if (this.player.skin === 1) {
            // Gold Chassis skin
            fillStyle = 'rgba(20, 15, 35, 0.9)';
            strokeStyle = '#ffb300';
            this.ctx.shadowColor = '#ffb300';
        } else if (this.player.skin === 2) {
            // Hyper Rainbow chassis (shifts glow based on active state)
            fillStyle = 'rgba(10, 8, 20, 0.95)';
            strokeStyle = color;
            lineWidth = 4;
        }

        // Draw neon glow outer wing hulls
        this.ctx.strokeStyle = strokeStyle;
        this.ctx.lineWidth = lineWidth;
        this.ctx.fillStyle = fillStyle;
        
        this.ctx.beginPath();
        // Delta shape: Nose (0, -height), Right wing (width/2, height/2), Center base (0, 0), Left wing (-width/2, height/2)
        this.ctx.moveTo(0, -h * 0.85);
        this.ctx.lineTo(w / 2, h * 0.35);
        this.ctx.lineTo(w * 0.15, h * 0.15);
        this.ctx.lineTo(0, h * 0.3);
        this.ctx.lineTo(-w * 0.15, h * 0.15);
        this.ctx.lineTo(-w / 2, h * 0.35);
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();

        // Draw cockpit shield dome
        this.ctx.shadowBlur = 0; // disable blur for inside detail
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        this.ctx.ellipse(0, -h * 0.15, w * 0.12, h * 0.3, 0, 0, Math.PI * 2);
        this.ctx.fill();

        // Active wing tip beacons
        this.ctx.fillStyle = '#ffffff';
        this.ctx.beginPath();
        this.ctx.arc(-w / 2, h * 0.35, 2.5, 0, Math.PI * 2);
        this.ctx.arc(w / 2, h * 0.35, 2.5, 0, Math.PI * 2);
        this.ctx.fill();

        // Magnet Aura (draw subtle magnetic rings pulsing if upgrade is active)
        if (this.upgrades.magnet > 0) {
            const magnetRadius = 35 + (this.upgrades.magnet * 10) + Math.sin(Date.now() / 150) * 8;
            this.ctx.strokeStyle = color;
            this.ctx.globalAlpha = 0.15;
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            this.ctx.arc(0, 0, magnetRadius, 0, Math.PI * 2);
            this.ctx.stroke();
        }

        this.ctx.restore();
    }

    drawFloatingTexts() {
        this.floatingTexts.forEach((t) => {
            this.ctx.save();
            this.ctx.font = `black 900 ${14 * t.scale}px var(--font-header)`;
            this.ctx.fillStyle = t.color;
            this.ctx.globalAlpha = t.alpha;
            this.ctx.textAlign = 'center';
            
            // Add subtle black drop shadow for legibility over bright visuals
            this.ctx.shadowBlur = 4;
            this.ctx.shadowColor = '#000000';
            
            this.ctx.fillText(t.text, t.x, t.y);
            this.ctx.restore();
        });
    }
}

// Instantiate globally
const gameEngine = new GameEngine();
window.gameEngine = gameEngine;

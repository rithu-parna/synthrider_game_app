/* ----------------------------------------------------
   SYNTHRIDER MAIN APPLICATION COORDINATOR
   ---------------------------------------------------- */

class AppCoordinator {
    constructor() {
        this.audio = window.gameAudio;
        this.game = window.gameEngine;

        // Player economy profiles
        this.profile = {
            highScore: 0,
            credits: 0,
            upgrades: {
                shield: 1,      // lvl 1 to 5
                magnet: 0,      // lvl 0 to 5
                multiplier: 1,  // lvl 1 to 5
                skin: 0         // 0: default, 1: Gold Chassis, 2: Cyber Pulse
            }
        };

        // Upgrade settings
        this.upgradePrices = {
            shield: [0, 80, 150, 250, 400],    // Cost to upgrade to level [1, 2, 3, 4, 5]
            magnet: [50, 100, 180, 300, 450],  // Cost to upgrade to level [1, 2, 3, 4, 5]
            multiplier: [0, 120, 200, 320, 500] // Cost to upgrade to level [1, 2, 3, 4, 5]
        };
        
        // Skin pricing
        this.skinPrices = [0, 250, 600]; // Cost to unlock skin [0, 1, 2]

        // Tutorial steps
        this.tutorialStep = 0;
        this.tutorialSteps = [
            {
                title: "SYSTEM INITIALIZATION",
                text: "Welcome, Operator. You are calibrating the SynthRider light interceptor. Your objective is to travel the resonance corridor and harvest light particles.",
                visual: "ship-demo-default"
            },
            {
                title: "DIRECTIONAL CONTROLS",
                text: "Use the LEFT/RIGHT ARROW keys (or A/D keys) to steer your ship between the three resonance lanes. Shift lanes quickly to align with incoming structures.",
                visual: "ship-demo-move"
            },
            {
                title: "PHASE REVOLUTION",
                text: "Press the SPACEBAR to toggle your ship's energy phase between CYAN and MAGENTA. This is critical for absorbing nodes and passing barrier walls.",
                visual: "ship-demo-phase"
            },
            {
                title: "RESONANCE NODES",
                text: "Collect energy spheres. You must match your ship's phase to the sphere's color (Cyan node -> Cyan ship). Harvesting wrong phases damages shields and breaks combos.",
                visual: "ship-demo-nodes"
            },
            {
                title: "LIGHT GATE BARRIERS",
                text: "Incoming solid wall barriers block paths. Switch to matching phase to pass straight through them. Striking a gate with mismatching phase causes major shield failure!",
                visual: "ship-demo-barriers"
            },
            {
                title: "SPIKE MINES",
                text: "Avoid gray spiked mine fields entirely. They are physical kinetic obstacles; switching phases will not protect you. Dodge them to save your hulls.",
                visual: "ship-demo-mines"
            }
        ];
    }

    /**
     * Launch application. Connects handlers and loads storage.
     */
    start() {
        // Expose coordinator globally
        window.appCoordinator = this;

        // Load profile save data
        this.loadProfile();

        // Initialize game canvas
        this.game.init('game-canvas');
        this.game.applyUpgrades(this.profile.upgrades);

        // Bind interactive UI clicks
        this.bindEvents();

        // Run UI loop
        this.uiLoop();
    }

    loadProfile() {
        const data = localStorage.getItem('synth_rider_profile');
        if (data) {
            try {
                const parsed = JSON.parse(data);
                if (parsed.upgrades) {
                    this.profile = { ...this.profile, ...parsed };
                }
            } catch (e) {
                console.error("Error parsing save data, restoring defaults", e);
            }
        }
        
        // Sync DOM scores
        document.getElementById('personal-best-display').innerText = this.profile.highScore.toLocaleString();
    }

    saveProfile() {
        localStorage.setItem('synth_rider_profile', JSON.stringify(this.profile));
    }

    bindEvents() {
        // 1. Audio Activation consent overlay
        document.getElementById('btn-enable-audio').addEventListener('click', () => {
            this.audio.init();
            document.getElementById('audio-consent').classList.remove('active');
            this.switchScreen('screen-menu');
        });

        // 2. Play game buttons
        document.getElementById('btn-start-classic').addEventListener('click', () => {
            this.switchScreen('screen-hud');
            this.game.startRun('classic');
        });

        document.getElementById('btn-start-zen').addEventListener('click', () => {
            this.switchScreen('screen-hud');
            this.game.startRun('zen');
        });

        // 3. Game Over Screen clicks
        document.getElementById('btn-go-retry').addEventListener('click', () => {
            this.switchScreen('screen-hud');
            this.game.startRun(this.game.gameMode);
        });

        document.getElementById('btn-go-shop').addEventListener('click', () => {
            this.openShop();
        });

        document.getElementById('btn-go-menu').addEventListener('click', () => {
            this.switchScreen('screen-menu');
        });

        // 4. Shop navigation
        document.getElementById('btn-open-shop').addEventListener('click', () => {
            this.openShop();
        });

        document.getElementById('btn-shop-back').addEventListener('click', () => {
            this.switchScreen('screen-menu');
        });

        // 5. Upgrade purchases
        document.getElementById('btn-upgrade-shield').addEventListener('click', () => this.buyUpgrade('shield'));
        document.getElementById('btn-upgrade-magnet').addEventListener('click', () => this.buyUpgrade('magnet'));
        document.getElementById('btn-upgrade-multiplier').addEventListener('click', () => this.buyUpgrade('multiplier'));
        document.getElementById('btn-upgrade-skin').addEventListener('click', () => this.buySkinUpgrade());

        // 6. Diagnostics panel navigation
        document.getElementById('btn-open-settings').addEventListener('click', () => {
            this.openSettings();
        });

        document.getElementById('btn-settings-back').addEventListener('click', () => {
            this.switchScreen('screen-menu');
        });

        // 7. Settings sliders/inputs
        document.getElementById('slider-music').addEventListener('input', (e) => {
            const val = parseInt(e.target.value);
            document.getElementById('music-vol-val').innerText = `${val}%`;
            this.audio.setVolume('music', val);
        });

        document.getElementById('slider-sfx').addEventListener('input', (e) => {
            const val = parseInt(e.target.value);
            document.getElementById('sfx-vol-val').innerText = `${val}%`;
            this.audio.setVolume('sfx', val);
        });

        document.getElementById('toggle-shake').addEventListener('change', (e) => {
            this.game.screenShakeEnabled = e.target.checked;
        });

        document.getElementById('select-difficulty').addEventListener('change', (e) => {
            this.audio.setDifficulty(e.target.value);
        });

        document.getElementById('btn-reset-data').addEventListener('click', () => {
            if (confirm("THIS WILL ERASE ALL UPGRADES AND HIGH SCORES. CONFIRM DE-ORBIT PROCEDURE?")) {
                localStorage.removeItem('synth_rider_profile');
                this.profile = {
                    highScore: 0,
                    credits: 0,
                    upgrades: { shield: 1, magnet: 0, multiplier: 1, skin: 0 }
                };
                this.saveProfile();
                this.game.applyUpgrades(this.profile.upgrades);
                this.loadProfile();
                alert("SYSTEM MEMORY FLUSHED.");
                this.switchScreen('screen-menu');
            }
        });

        // 8. Tutorial Screen clicks
        document.getElementById('btn-tutorial').addEventListener('click', () => {
            this.openTutorial();
        });
        document.getElementById('btn-tutorial-next').addEventListener('click', () => {
            this.advanceTutorial(1);
        });
        document.getElementById('btn-tutorial-prev').addEventListener('click', () => {
            this.advanceTutorial(-1);
        });
        document.getElementById('btn-tutorial-skip').addEventListener('click', () => {
            this.switchScreen('screen-menu');
        });

        // 9. Mobile Touch Controls
        const touchLeft = document.getElementById('btn-touch-left');
        const touchRight = document.getElementById('btn-touch-right');
        const touchPhase = document.getElementById('btn-touch-phase');

        if (touchLeft) {
            touchLeft.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                this.game.movePlayer(-1);
            });
        }
        if (touchRight) {
            touchRight.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                this.game.movePlayer(1);
            });
        }
        if (touchPhase) {
            touchPhase.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                this.game.togglePolarity();
            });
        }
    }

    switchScreen(screenId) {
        // Deactivate all screens
        const screens = document.querySelectorAll('.overlay-screen');
        screens.forEach(s => s.classList.remove('active'));

        // Activate target screen
        const target = document.getElementById(screenId);
        if (target) {
            target.classList.add('active');
        }
    }

    /* ----------------------------------------------------
       SHOP LOGIC
       ---------------------------------------------------- */

    openShop() {
        this.switchScreen('screen-shop');
        this.updateShopUI();
    }

    updateShopUI() {
        // Update total credits display
        document.getElementById('shop-credits-value').innerText = this.profile.credits;
        
        // Update Shield integrity buttons/dots
        this.syncShopItemUI('shield', this.profile.upgrades.shield, 5);
        
        // Update Magnet attractor buttons/dots
        this.syncShopItemUI('magnet', this.profile.upgrades.magnet, 5);

        // Update Multiplier collector buttons/dots
        this.syncShopItemUI('multiplier', this.profile.upgrades.multiplier, 5);

        // Sync Custom Aero-Chassis Skins
        this.syncSkinUI();
    }

    syncShopItemUI(key, currentLvl, maxLvl) {
        const card = document.querySelector(`.shop-item-card[data-upgrade="${key}"]`);
        if (!card) return;

        // Sync level indicator dots
        const dots = card.querySelectorAll('.item-level-indicator .dot');
        dots.forEach((dot, index) => {
            dot.className = 'dot'; // reset
            if (index < currentLvl) {
                // Highlight level
                dot.classList.add(currentLvl === maxLvl ? 'maxed' : 'active');
            }
        });

        const btn = card.querySelector('.btn-shop');
        if (currentLvl >= maxLvl) {
            btn.innerHTML = 'MAX CAPACITY';
            btn.disabled = true;
            btn.className = 'btn btn-shop btn-secondary';
        } else {
            const nextLvlCost = this.upgradePrices[key][currentLvl];
            btn.innerHTML = `UPGRADE <span class="cost">${nextLvlCost} CR</span>`;
            btn.disabled = this.profile.credits < nextLvlCost;
            btn.className = 'btn btn-shop btn-primary';
        }
    }

    syncSkinUI() {
        const card = document.querySelector('.shop-item-card[data-upgrade="skin"]');
        if (!card) return;

        const currentSkin = this.profile.upgrades.skin;
        const dots = card.querySelectorAll('.item-level-indicator .dot');
        
        // Set dots to highlight unlocked skins
        dots.forEach((dot, index) => {
            dot.className = 'dot';
            if (index <= currentSkin) {
                dot.classList.add('maxed');
            }
        });

        const btn = document.getElementById('btn-upgrade-skin');
        if (currentSkin >= 2) {
            btn.innerHTML = 'ALL SKINS ACTIVE';
            btn.disabled = true;
            btn.className = 'btn btn-shop btn-secondary';
        } else {
            const nextSkinIndex = currentSkin + 1;
            const cost = this.skinPrices[nextSkinIndex];
            
            let skinNames = ["", "GOLD CHASSIS", "HYPER PULSE"];
            btn.innerHTML = `UNLOCK ${skinNames[nextSkinIndex]} <span class="cost">${cost} CR</span>`;
            btn.disabled = this.profile.credits < cost;
            btn.className = 'btn btn-shop btn-primary';
        }
    }

    buyUpgrade(key) {
        const currentLvl = this.profile.upgrades[key];
        const cost = this.upgradePrices[key][currentLvl];

        if (this.profile.credits >= cost && currentLvl < 5) {
            this.profile.credits -= cost;
            this.profile.upgrades[key]++;
            
            this.saveProfile();
            this.game.applyUpgrades(this.profile.upgrades);
            this.updateShopUI();
            
            this.audio.playSFX('collect');
        }
    }

    buySkinUpgrade() {
        const currentSkin = this.profile.upgrades.skin;
        const nextSkinIndex = currentSkin + 1;
        const cost = this.skinPrices[nextSkinIndex];

        if (this.profile.credits >= cost && currentSkin < 2) {
            this.profile.credits -= cost;
            this.profile.upgrades.skin = nextSkinIndex;
            
            this.saveProfile();
            this.game.applyUpgrades(this.profile.upgrades);
            this.updateShopUI();
            
            this.audio.playSFX('collect');
        }
    }

    /* ----------------------------------------------------
       DIAGNOSTICS & TUTORIAL PANELS
       ---------------------------------------------------- */

    openSettings() {
        this.switchScreen('screen-settings');
        
        // Sync values to DOM
        document.getElementById('slider-music').value = this.audio.settings.musicVolume * 100;
        document.getElementById('music-vol-val').innerText = `${Math.round(this.audio.settings.musicVolume * 100)}%`;
        
        document.getElementById('slider-sfx').value = this.audio.settings.sfxVolume * 100;
        document.getElementById('sfx-vol-val').innerText = `${Math.round(this.audio.settings.sfxVolume * 100)}%`;

        document.getElementById('toggle-shake').checked = this.game.screenShakeEnabled;
        document.getElementById('select-difficulty').value = this.audio.difficulty;
    }

    openTutorial() {
        this.tutorialStep = 0;
        this.switchScreen('screen-tutorial');
        this.renderTutorialStep();
    }

    advanceTutorial(direction) {
        this.tutorialStep = Math.max(0, Math.min(this.tutorialSteps.length - 1, this.tutorialStep + direction));
        this.renderTutorialStep();
    }

    renderTutorialStep() {
        const step = this.tutorialSteps[this.tutorialStep];
        
        // Update text
        document.getElementById('tutorial-title').innerText = step.title;
        document.getElementById('tutorial-text').innerText = step.text;

        // Button disabled states
        document.getElementById('btn-tutorial-prev').disabled = this.tutorialStep === 0;
        
        const nextBtn = document.getElementById('btn-tutorial-next');
        if (this.tutorialStep === this.tutorialSteps.length - 1) {
            nextBtn.innerHTML = "FINALIZE CALIBRATION";
        } else {
            nextBtn.innerHTML = "NEXT";
        }

        // Render step animation previews inside the tutorial card visual panel
        const visualPanel = document.getElementById('tutorial-step-visual');
        visualPanel.innerHTML = ''; // reset

        // Custom graphic previews for slides
        if (this.tutorialStep === 0) {
            // Default static ship
            const ship = document.createElement('div');
            ship.className = 'tutorial-ship-model cyan';
            visualPanel.appendChild(ship);
        } else if (this.tutorialStep === 1) {
            // Animating left-right ship
            const wrapper = document.createElement('div');
            wrapper.style.display = 'flex';
            wrapper.style.gap = '50px';
            
            const leftPrompt = document.createElement('div');
            leftPrompt.innerText = '◀ A / Left';
            leftPrompt.style.fontFamily = 'var(--font-header)';
            leftPrompt.style.color = 'var(--cyan)';
            
            const rightPrompt = document.createElement('div');
            rightPrompt.innerText = 'D / Right ▶';
            rightPrompt.style.fontFamily = 'var(--font-header)';
            rightPrompt.style.color = 'var(--cyan)';
            
            wrapper.appendChild(leftPrompt);
            wrapper.appendChild(rightPrompt);
            visualPanel.appendChild(wrapper);
        } else if (this.tutorialStep === 2) {
            // Polarity swap demo
            const ship = document.createElement('div');
            ship.className = 'tutorial-ship-model cyan';
            visualPanel.appendChild(ship);
            
            // Periodically switch color of the ship
            let colorState = 'cyan';
            const interval = setInterval(() => {
                if (!visualPanel.contains(ship)) {
                    clearInterval(interval);
                    return;
                }
                colorState = colorState === 'cyan' ? 'magenta' : 'cyan';
                ship.className = `tutorial-ship-model ${colorState}`;
            }, 800);

            const spacePrompt = document.createElement('div');
            spacePrompt.innerText = '[ SPACEBAR ]';
            spacePrompt.style.position = 'absolute';
            spacePrompt.style.bottom = '10px';
            spacePrompt.style.fontFamily = 'var(--font-header)';
            spacePrompt.style.fontSize = '12px';
            visualPanel.appendChild(spacePrompt);
        } else if (this.tutorialStep === 3) {
            // Nodes collection demo
            const ship = document.createElement('div');
            ship.className = 'tutorial-ship-model cyan';
            ship.style.position = 'relative';
            ship.style.top = '15px';
            
            const node = document.createElement('div');
            node.style.width = '20px';
            node.style.height = '20px';
            node.style.borderRadius = '50%';
            node.style.background = 'var(--cyan)';
            node.style.boxShadow = '0 0 10px var(--cyan)';
            node.style.position = 'absolute';
            node.style.top = '15px';
            
            visualPanel.appendChild(node);
            visualPanel.appendChild(ship);
        } else if (this.tutorialStep === 4) {
            // Barrier gateway demo
            const barrier = document.createElement('div');
            barrier.style.width = '120px';
            barrier.style.height = '20px';
            barrier.style.background = 'rgba(255, 0, 127, 0.25)';
            barrier.style.border = '2px solid var(--magenta)';
            barrier.style.boxShadow = '0 0 10px var(--magenta)';
            barrier.style.display = 'flex';
            barrier.style.justifyContent = 'center';
            barrier.style.alignItems = 'center';
            barrier.style.fontFamily = 'var(--font-header)';
            barrier.style.fontSize = '10px';
            barrier.innerText = 'PASS PHASE';
            
            visualPanel.appendChild(barrier);
        } else if (this.tutorialStep === 5) {
            // Mines obstacle demo
            const mine = document.createElement('div');
            mine.style.width = '24px';
            mine.style.height = '24px';
            mine.style.background = '#171328';
            mine.style.border = '2px solid #ff9d00';
            mine.style.boxShadow = '0 0 10px #ff9d00';
            mine.style.borderRadius = '50%';
            mine.style.display = 'flex';
            mine.style.justifyContent = 'center';
            mine.style.alignItems = 'center';
            mine.style.color = '#ff3344';
            mine.innerText = '💥';
            mine.style.fontSize = '11px';
            
            const text = document.createElement('div');
            text.innerText = 'DODGE DETONATOR';
            text.style.position = 'absolute';
            text.style.bottom = '10px';
            text.style.fontFamily = 'var(--font-header)';
            text.style.fontSize = '10px';
            text.style.color = '#ff9d00';
            
            visualPanel.appendChild(mine);
            visualPanel.appendChild(text);
        }

        // Final step redirects to main menu
        nextBtn.onclick = () => {
            if (this.tutorialStep === this.tutorialSteps.length - 1) {
                this.switchScreen('screen-menu');
            } else {
                this.advanceTutorial(1);
            }
        };
    }

    /* ----------------------------------------------------
       GAMEPLAY COMPLETED CALBACKS
       ---------------------------------------------------- */

    onRunCompleted(stats) {
        // Switch to gameover panel
        this.switchScreen('screen-game-over');
        
        // Sync stats to screen
        document.getElementById('go-score').innerText = stats.score.toLocaleString();
        document.getElementById('go-combo').innerText = `x${stats.maxCombo}`;
        document.getElementById('go-credits').innerText = stats.credits;
        
        // Check new high score record
        let isNewRecord = false;
        if (stats.score > this.profile.highScore) {
            this.profile.highScore = stats.score;
            isNewRecord = true;
        }

        // Deposit credits earned
        this.profile.credits += stats.credits;

        // Save
        this.saveProfile();

        // Update record overlay
        const recordRow = document.getElementById('go-new-record');
        if (isNewRecord) {
            recordRow.classList.remove('hidden');
        } else {
            recordRow.classList.add('hidden');
        }

        // Sync DOM local records
        document.getElementById('personal-best-display').innerText = this.profile.highScore.toLocaleString();
    }

    /* ----------------------------------------------------
       HUD SYNC UPDATE LOOP
       ---------------------------------------------------- */

    uiLoop() {
        if (this.game.state === 'playing') {
            // Update HUD values
            document.getElementById('hud-score').innerText = String(Math.floor(this.game.score)).padStart(6, '0');
            document.getElementById('hud-combo').innerText = `x${this.game.combo}`;
            
            const comboPercent = (this.game.comboProgress / this.game.comboMaxProgress) * 100;
            document.getElementById('hud-combo-progress').style.width = `${comboPercent}%`;
            
            document.getElementById('hud-credits').innerText = this.game.creditsEarnedThisRun;
            
            // Shield calculations
            const shieldPercent = Math.max(0, (this.game.player.shield / this.game.player.maxShield) * 100);
            const shieldBar = document.getElementById('hud-shield');
            shieldBar.style.width = `${shieldPercent}%`;
            document.getElementById('hud-shield-text').innerText = `${Math.round(shieldPercent)}%`;

            if (shieldPercent < 30) {
                shieldBar.style.background = 'linear-gradient(90deg, #ff3344 0%, #aa1122 100%)';
                shieldBar.style.boxShadow = '0 0 10px #ff3344';
            } else {
                shieldBar.style.background = 'linear-gradient(90deg, #00f0ff 0%, #0088dd 100%)';
                shieldBar.style.boxShadow = '0 0 10px #00f0ff';
            }

            // Polarity badge classes
            const polarityBadge = document.getElementById('polarity-badge');
            if (this.game.player.polarity === 'cyan') {
                polarityBadge.innerText = 'CYAN';
                polarityBadge.className = 'polarity-badge cyan';
            } else {
                polarityBadge.innerText = 'MAGENTA';
                polarityBadge.className = 'polarity-badge magenta';
            }
        }

        // Run continuous updates
        requestAnimationFrame(() => this.uiLoop());
    }
}

// Start application on page load
window.addEventListener('DOMContentLoaded', () => {
    const app = new AppCoordinator();
    app.start();
});

# ⚡ SYNTHRIDER // Neon Resonance Pulse

SynthRider is a high-speed, beat-driven rhythm-runner game built using pure JavaScript, HTML5 Canvas, and the native browser Web Audio API. Players navigate a light-interceptor ship through a dynamic, procedurally generated resonance corridor, matching polarity phases to absorb energy nodes and phase-shift through incoming gate barriers.

---

## 🕹️ Gameplay & Controls

### Main Actions
* **Steer Left/Right**: Use the **A / D** keys or **LEFT / RIGHT ARROW** keys to glide between the three lanes.
* **Phase/Polarity Shift**: Press the **SPACEBAR** to toggle your ship's energy polarity between **CYAN** and **MAGENTA**.
* **Reset Calibration**: Press **R** during gameplay to restart your runner sequence immediately.

### Objects & Hazards
1. **Resonance Nodes (Spheres)**: Collect spheres to charge your combo and increase your score. You **must** match your ship's color phase to the node's phase (e.g., Cyan ship collects Cyan node).
2. **Light Gate Barriers**: Solid neon wall barriers blocking all three lanes. You can pass straight through them **only** if your ship's phase matches the barrier's color. Striking a gate with a mismatching phase causes massive shield damage!
3. **Spike Mines**: Gray kinetic detonators. These are physical hazards—switching phases will not protect you. You must steer around them.

---

## 🔬 Upgrades Lab

Collect credits during runs to upgrade your systems in the Shop:
* **Shield Integrity**: Increases maximum hull shield capacity to absorb multiple kinetic collisions.
* **Magnet Attractor**: Generates a gravitational field drawing matching color nodes to your ship's lane.
* **Multiplier Boost**: Enhances score multipliers for maintaining long, uninterrupted collection streaks.
* **Aero-Chassis Skins**: Customize your ship's cosmetic style with **Default Blue**, **Gold Chassis**, or **Hyper Pulse**.

---

## 🎵 Real-time Audio Synthesizer

The sound system generates electronic sounds dynamically inside the browser via the Web Audio API (no external MP3/WAV assets required):
* **Ethereal Synth Pad**: A low-frequency, modulating background synth pad that shifts harmonics based on speed.
* **Resonance SFX**: Procedural sound waves triggering when collecting nodes, phase shifting, or taking impacts.
* **Volume Controls**: Independent settings for music synthesis and beat sound effects inside the Diagnostics panel.

---

## 🛠️ Project Structure

```
├── index.html     # App HUD overlays, settings panel, shop, and canvas hook
├── styles.css     # Glassmorphic panels, CRT scanlines, neon light animations
├── app.js         # Player economy profile saver, shop logic, diagnostics
├── game.js        # Canvas drawing loops, procedural corridor generator
├── audio.js       # Web Audio API synthesizer node nodes, SFX players
├── favicon.svg    # Retro delta ship logo favicon
└── .gitignore     # Git repository configuration
```

---

## 🚀 Running Locally

The project uses Vite for hot-reloading and development.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run the local dev server:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:5173` in your browser. Ensure you click **SYNCHRONIZE AUDIO CORES** to enable sound synthesis.

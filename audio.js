/* ----------------------------------------------------
   SYNTHRIDER AUDIO ENGINE
   ---------------------------------------------------- */

class AudioEngine {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.musicGain = null;
        this.sfxGain = null;
        this.analyser = null;

        // Music playback state
        this.isPlaying = false;
        this.tempo = 112; // BPM
        this.baseTempo = 112;
        this.maxTempo = 150;
        this.difficulty = 'normal'; // easy, normal, hard
        
        // Scheduler state
        this.currentStep = 0; // 0 to 15 (sixteenth notes in 4/4)
        this.currentBar = 0;
        this.nextNoteTime = 0.0;
        this.lookahead = 25.0; // ms
        this.scheduleAheadTime = 0.1; // sec
        this.timerId = null;

        // Noise buffer for drums and SFX
        this.noiseBuffer = null;

        // Gameplay audio modifiers
        this.comboLevel = 1;
        
        // Synth settings
        this.settings = {
            musicVolume: 0.8,
            sfxVolume: 0.7
        };

        // Chord progression: Am (4 bars) -> F (4 bars) -> Dm (4 bars) -> G (4 bars)
        // Expressed as MIDI root notes: A1(33), F1(29), D1(26), G1(31)
        this.progression = [
            { root: 33, name: 'Am', chordNotes: [57, 60, 64, 69] }, // A3, C4, E4, A4
            { root: 29, name: 'F',  chordNotes: [53, 57, 60, 65] }, // F3, A3, C4, F4
            { root: 26, name: 'Dm', chordNotes: [50, 53, 57, 62] }, // D3, F3, A3, D4
            { root: 31, name: 'G',  chordNotes: [55, 59, 62, 67] }  // G3, B3, D4, G4
        ];
    }

    /**
     * Initialize Audio Context and Nodes.
     * Must be called on user interaction (consent button).
     */
    init() {
        if (this.ctx) return;

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContextClass();

        // Create main nodes
        this.masterGain = this.ctx.createGain();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 128; // Fast FFT for simple visualizers

        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        // Set volumes
        this.musicGain.gain.value = this.settings.musicVolume;
        this.sfxGain.gain.value = this.settings.sfxVolume;

        // Node routing:
        // Instruments -> MusicGain -> MasterGain -> Destination
        // SFX -> SFXGain -> MasterGain -> Destination
        // MasterGain -> Analyser -> Destination
        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);

        // Generate noise buffer
        this.generateNoiseBuffer();

        // Set up stereo delay effect node for arpeggiator
        this.setupDelayNode();
    }

    generateNoiseBuffer() {
        const bufferSize = this.ctx.sampleRate * 2; // 2 seconds of noise
        this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
    }

    setupDelayNode() {
        this.delayNode = this.ctx.createDelay(1.0);
        this.delayFeedback = this.ctx.createGain();
        
        // Delay settings (retro echo)
        this.delayNode.delayTime.value = 0.25; // Quarter note delay at ~120BPM
        this.delayFeedback.gain.value = 0.35; // 35% echo bleed

        this.delayNode.connect(this.delayFeedback);
        this.delayFeedback.connect(this.delayNode);
        this.delayNode.connect(this.musicGain);
    }

    /**
     * Start the music generator.
     */
    start() {
        if (!this.ctx) this.init();
        if (this.isPlaying) return;

        // Resume context in case browser suspended it
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }

        this.isPlaying = true;
        this.currentStep = 0;
        this.currentBar = 0;
        this.tempo = this.baseTempo;
        this.nextNoteTime = this.ctx.currentTime + 0.05;

        // Start scheduler loop
        this.timerId = setInterval(() => this.scheduler(), this.lookahead);
    }

    /**
     * Stop the music generator.
     */
    stop() {
        this.isPlaying = false;
        if (this.timerId) {
            clearInterval(this.timerId);
            this.timerId = null;
        }
    }

    /**
     * Scheduler handles the lookahead queuing of notes.
     */
    scheduler() {
        while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadTime) {
            this.scheduleNote(this.currentStep, this.nextNoteTime);
            this.advanceStep();
        }
    }

    advanceStep() {
        const secondsPerBeat = 60.0 / this.tempo;
        const secondsPerStep = secondsPerBeat / 4.0; // 16th notes
        
        this.nextNoteTime += secondsPerStep;

        this.currentStep = (this.currentStep + 1) % 16;
        if (this.currentStep === 0) {
            this.currentBar = (this.currentBar + 1) % 16; // 16-bar sequence
        }
    }

    /**
     * Schedules standard synth instruments based on step.
     */
    scheduleNote(step, time) {
        // Find active chord in our progression
        // We have 4 chords, each lasting 4 bars. Total sequence is 16 bars.
        const chordIndex = Math.floor(this.currentBar / 4) % 4;
        const chord = this.progression[chordIndex];

        // 1. DRUMS (4/4 beat)
        // Kick on every beat: 0, 4, 8, 12
        if (step === 0 || step === 4 || step === 8 || step === 12) {
            this.playKickSynth(time);
        }

        // Snare on beats 2 and 4: 4, 12
        if (step === 4 || step === 12) {
            this.playSnareSynth(time);
        }

        // Hi-hats
        // Closed hat on 16th subdivisions: 2, 6, 10
        // Open hat on step 14 (classic groove)
        if (step === 2 || step === 6 || step === 10) {
            this.playHihatSynth(time, false);
        } else if (step === 14) {
            this.playHihatSynth(time, true);
        }

        // 2. CYBERPUNK BASSLINE
        // Plays driving 8th notes: 0, 2, 4, 6, 8, 10, 12, 14
        if (step % 2 === 0) {
            // Alternate between root note and upper octave
            const isOctave = (step % 4 === 2 || step % 4 === 3);
            const midiNote = chord.root + (isOctave ? 12 : 0);
            this.playBassSynth(midiNote, time);
        }

        // 3. MELODY / ARPEGGIATOR (Dynamic based on Combo Level)
        // Combo level 1: No lead.
        // Combo level 2: Occasional high-pitch chords.
        // Combo level 3: Constant rhythm arpeggiator.
        // Combo level 4+: Arpeggiator + extra delayed notes.
        if (this.comboLevel >= 2) {
            const chordNotes = chord.chordNotes;
            
            if (this.comboLevel === 2) {
                // Play chord pad on beat 1 (step 0)
                if (step === 0) {
                    chordNotes.forEach(note => this.playLeadSynth(note, time, 1.2));
                }
            } else {
                // Arpeggiator pattern (16th notes)
                // We define an arpeggio index based on the step
                const arpPatterns = [0, 1, 2, 1, 3, 2, 1, 2, 0, 1, 2, 1, 3, 2, 1, 3];
                const noteIndex = arpPatterns[step] % chordNotes.length;
                const baseNote = chordNotes[noteIndex];
                
                // For combos 4+, shift some notes an octave higher
                const octShift = (this.comboLevel >= 4 && step % 4 === 0) ? 12 : 0;
                
                this.playLeadSynth(baseNote + octShift, time, 0.25);
            }
        }
    }

    /**
     * Pitch to Frequency converter.
     */
    midiToFreq(note) {
        return 440 * Math.pow(2, (note - 69) / 12);
    }

    /* ----------------------------------------------------
       SYNTHESIZER INSTRUMENTS IMPLEMENTATION
       ---------------------------------------------------- */

    playKickSynth(time) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.connect(gain);
        gain.connect(this.musicGain);

        osc.type = 'sine';
        // Kick sweep: starts high (150Hz) and sweeps down rapidly to 0.01Hz
        osc.frequency.setValueAtTime(150, time);
        osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.12);

        // Amplitude envelope: clicky transient, then decay
        gain.gain.setValueAtTime(1.0, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.12);

        osc.start(time);
        osc.stop(time + 0.13);
    }

    playSnareSynth(time) {
        // Snare is composed of low drum body (triangle sweep) + metal wires (filtered white noise)
        
        // 1. Noise Component
        const noiseSource = this.ctx.createBufferSource();
        noiseSource.buffer = this.noiseBuffer;
        
        const noiseFilter = this.ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.value = 1000;
        
        const noiseGain = this.ctx.createGain();
        
        noiseSource.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.musicGain);

        noiseGain.gain.setValueAtTime(0.55, time);
        noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.18);

        // 2. Tone Component
        const osc = this.ctx.createOscillator();
        const toneGain = this.ctx.createGain();

        osc.connect(toneGain);
        toneGain.connect(this.musicGain);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(180, time);
        osc.frequency.exponentialRampToValueAtTime(100, time + 0.08);

        toneGain.gain.setValueAtTime(0.4, time);
        toneGain.gain.exponentialRampToValueAtTime(0.01, time + 0.08);

        // Play both
        noiseSource.start(time);
        noiseSource.stop(time + 0.2);

        osc.start(time);
        osc.stop(time + 0.1);
    }

    playHihatSynth(time, isOpen = false) {
        const source = this.ctx.createBufferSource();
        source.buffer = this.noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 7500;

        const gain = this.ctx.createGain();

        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);

        const decay = isOpen ? 0.16 : 0.04;
        const vol = isOpen ? 0.25 : 0.18;

        gain.gain.setValueAtTime(vol, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + decay);

        source.start(time);
        source.stop(time + decay + 0.02);
    }

    playBassSynth(midiNote, time) {
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);

        const freq = this.midiToFreq(midiNote);

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq, time);

        // Detuned second oscillator for fatness
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 1.005, time);

        // Snappy lowpass envelope
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1200, time);
        filter.frequency.exponentialRampToValueAtTime(160, time + 0.14);

        // Amplitude envelope
        gain.gain.setValueAtTime(0.65, time);
        gain.gain.exponentialRampToValueAtTime(0.01, time + 0.17);

        osc1.start(time);
        osc2.start(time);
        osc1.stop(time + 0.18);
        osc2.stop(time + 0.18);
    }

    playLeadSynth(midiNote, time, duration = 0.2) {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.connect(filter);
        filter.connect(gain);
        // Connect to delay line for echo, and directly to music output
        gain.connect(this.musicGain);
        if (this.delayNode) {
            gain.connect(this.delayNode);
        }

        const freq = this.midiToFreq(midiNote);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, time);

        // Add a slight vibrato using LFO if needed, or keep it basic for performance
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(3000, time);
        
        // Attack-Decay envelope
        gain.gain.setValueAtTime(0.01, time);
        gain.gain.linearRampToValueAtTime(0.3, time + 0.02); // 20ms attack
        gain.gain.exponentialRampToValueAtTime(0.01, time + duration);

        osc.start(time);
        osc.stop(time + duration + 0.05);
    }

    /* ----------------------------------------------------
       GAMEPLAY SOUND EFFECTS
       ---------------------------------------------------- */

    playSFX(name) {
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();

        const time = this.ctx.currentTime;

        switch (name) {
            case 'collect':
                this.triggerCollectSFX(time);
                break;
            case 'shift':
                this.triggerShiftSFX(time);
                break;
            case 'damage':
                this.triggerDamageSFX(time);
                break;
            case 'gameover':
                this.triggerGameOverSFX(time);
                break;
        }
    }

    triggerCollectSFX(time) {
        // Double chime
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.sfxGain);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, time); // A5
        osc.frequency.setValueAtTime(1318.51, time + 0.06); // E6

        gain.gain.setValueAtTime(0.35, time);
        gain.gain.linearRampToValueAtTime(0.35, time + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

        osc.start(time);
        osc.stop(time + 0.22);
    }

    triggerShiftSFX(time) {
        // Cyber laser zwoop
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.sfxGain);

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, time);
        osc.frequency.exponentialRampToValueAtTime(1200, time + 0.08);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 2500;
        osc.disconnect(gain);
        osc.connect(filter);
        filter.connect(gain);

        gain.gain.setValueAtTime(0.18, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);

        osc.start(time);
        osc.stop(time + 0.1);
    }

    triggerDamageSFX(time) {
        // Deep glitch crash
        const osc = this.ctx.createOscillator();
        const noise = this.ctx.createBufferSource();
        const noiseFilter = this.ctx.createBiquadFilter();
        const mainGain = this.ctx.createGain();

        noise.buffer = this.noiseBuffer;
        noiseFilter.type = 'lowpass';
        noiseFilter.frequency.setValueAtTime(800, time);
        noiseFilter.frequency.exponentialRampToValueAtTime(150, time + 0.25);

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, time);
        osc.frequency.linearRampToValueAtTime(40, time + 0.25);

        noise.connect(noiseFilter);
        noiseFilter.connect(mainGain);
        osc.connect(mainGain);
        mainGain.connect(this.sfxGain);

        mainGain.gain.setValueAtTime(0.7, time);
        mainGain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);

        noise.start(time);
        osc.start(time);
        noise.stop(time + 0.3);
        osc.stop(time + 0.3);
    }

    triggerGameOverSFX(time) {
        // Slow falling detuned doom chord
        const oscCount = 3;
        const freqs = [110, 138.6, 164.8]; // A2, C#3, E3 (Major chord for dramatic effect)
        const duration = 1.8;

        const mainGain = this.ctx.createGain();
        mainGain.connect(this.sfxGain);
        
        mainGain.gain.setValueAtTime(0.6, time);
        mainGain.gain.exponentialRampToValueAtTime(0.001, time + duration);

        for (let i = 0; i < oscCount; i++) {
            const osc = this.ctx.createOscillator();
            osc.connect(mainGain);
            osc.type = 'sawtooth';
            
            // detune
            osc.frequency.setValueAtTime(freqs[i] * (1.0 - 0.01 * i), time);
            osc.frequency.linearRampToValueAtTime(freqs[i] * 0.4, time + duration);

            osc.start(time);
            osc.stop(time + duration + 0.1);
        }
    }

    /* ----------------------------------------------------
       CONTROLLER API METHODS
       ---------------------------------------------------- */

    setVolume(type, pct) {
        const val = pct / 100;
        if (type === 'music') {
            this.settings.musicVolume = val;
            if (this.musicGain) this.musicGain.gain.value = val;
        } else if (type === 'sfx') {
            this.settings.sfxVolume = val;
            if (this.sfxGain) this.sfxGain.gain.value = val;
        }
    }

    setComboLevel(level) {
        // 1 to 4+
        this.comboLevel = Math.max(1, Math.floor(level));
    }

    setDifficulty(diff) {
        this.difficulty = diff;
    }

    increaseTempo(amount) {
        if (!this.isPlaying) return;
        
        let multiplier = 1.0;
        if (this.difficulty === 'easy') multiplier = 0.5;
        if (this.difficulty === 'hard') multiplier = 1.6;

        this.tempo = Math.min(this.maxTempo, this.tempo + amount * multiplier);
        
        // Update arpeggiator delay time in sync with tempo
        if (this.delayNode) {
            const secondsPerBeat = 60.0 / this.tempo;
            this.delayNode.delayTime.value = secondsPerBeat / 2.0; // 8th note delay
        }
    }

    getTempo() {
        return this.tempo;
    }

    getFrequencyData() {
        if (!this.analyser) return null;
        const array = new Uint8Array(this.analyser.frequencyBinCount);
        this.analyser.getByteFrequencyData(array);
        return array;
    }
}

// Instantiate globally
const gameAudio = new AudioEngine();
window.gameAudio = gameAudio;

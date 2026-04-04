// === AUDIO SYSTEM (procedural sounds via Web Audio API) ===

class AudioSystem {
    constructor() {
        this.ctx = null;
        this.enabled = true;
        this.volume = 0.3;
    }

    init() {
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            this.enabled = false;
        }
    }

    play(sound) {
        if (!this.enabled || !this.ctx) return;
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }

        switch (sound) {
            case 'click': this._playTone(800, 0.05, 'sine', 0.2); break;
            case 'build': this._playNoise(0.15, 200, 600); break;
            case 'death': this._playTone(200, 0.3, 'sawtooth', 0.15, -2); break;
            case 'birth': this._playTone(600, 0.15, 'sine', 0.2, 2); break;
            case 'attack': this._playNoise(0.08, 100, 400); break;
            case 'research': this._playTone(500, 0.2, 'sine', 0.15, 3); break;
            case 'lightning': this._playNoise(0.4, 50, 2000); break;
            case 'earthquake': this._playTone(60, 0.5, 'sawtooth', 0.3); break;
            case 'select': this._playTone(1000, 0.03, 'sine', 0.15); break;
            case 'error': this._playTone(200, 0.15, 'square', 0.1); break;
            case 'victory': this._playMelody([523, 659, 784, 1047], 0.15); break;
            case 'defeat': this._playMelody([400, 350, 300, 200], 0.2); break;
        }
    }

    _playTone(freq, duration, type = 'sine', vol = 0.2, pitchShift = 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        if (pitchShift !== 0) {
            osc.frequency.linearRampToValueAtTime(
                freq + pitchShift * 100,
                this.ctx.currentTime + duration
            );
        }
        gain.gain.setValueAtTime(vol * this.volume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    _playNoise(duration, lowFreq, highFreq) {
        const bufferSize = this.ctx.sampleRate * duration;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;

        const bandpass = this.ctx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.frequency.value = (lowFreq + highFreq) / 2;
        bandpass.Q.value = 0.5;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.15 * this.volume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

        source.connect(bandpass);
        bandpass.connect(gain);
        gain.connect(this.ctx.destination);
        source.start();
        source.stop(this.ctx.currentTime + duration);
    }

    _playMelody(notes, noteDuration) {
        notes.forEach((freq, i) => {
            setTimeout(() => this._playTone(freq, noteDuration, 'sine', 0.25), i * noteDuration * 1000);
        });
    }
}

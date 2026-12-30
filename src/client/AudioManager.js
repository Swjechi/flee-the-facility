export class AudioManager {
  constructor() {
    this.ctx = null;
    this.lastHeartbeat = 0;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playTone(freq, duration, type = 'sine', gainVal = 0.15, freqEnd = null) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playEvent(type) {
    switch (type) {
      case 'hammer_swing':
        this.playTone(220, 0.18, 'triangle', 0.14, 90);
        break;
      case 'hammer_hit':
        this.playTone(110, 0.35, 'sawtooth', 0.25, 40);
        break;
      case 'pc_hacked':
        this.playTone(523, 0.15, 'sine', 0.15, 784);
        setTimeout(() => this.playTone(784, 0.25, 'sine', 0.15, 1046), 140);
        break;
      case 'skillcheck_ok':
        this.playTone(660, 0.12, 'sine', 0.12, 880);
        break;
      case 'skillcheck_fail':
        this.playTone(160, 0.35, 'sawtooth', 0.22, 80);
        break;
      case 'pod_freeze':
        this.playTone(420, 0.4, 'square', 0.12, 180);
        break;
      case 'pod_rescue':
        this.playTone(440, 0.2, 'triangle', 0.15, 660);
        break;
      case 'exits_powered':
        this.playTone(440, 0.4, 'sawtooth', 0.15, 620);
        setTimeout(() => this.playTone(440, 0.4, 'sawtooth', 0.15, 620), 450);
        break;
      case 'runner_activate':
        this.playTone(180, 0.35, 'sawtooth', 0.18, 360);
        break;
      case 'player_escaped':
        this.playTone(587, 0.2, 'sine', 0.16, 880);
        break;
    }
  }

  updateHeartbeat(beastDistance, maxDist) {
    if (this.muted || !this.ctx || beastDistance >= maxDist) return;
    const intensity = Math.max(0, 1 - beastDistance / maxDist);
    const intervalMs = 1150 - intensity * 780; // 1.15s down to 0.37s
    const nowMs = performance.now();
    if (nowMs - this.lastHeartbeat >= intervalMs) {
      this.lastHeartbeat = nowMs;
      const vol = 0.05 + intensity * 0.22;
      this.playTone(58, 0.14, 'sine', vol, 36);
      setTimeout(() => this.playTone(50, 0.16, 'sine', vol * 0.75, 32), 140);
    }
  }
}

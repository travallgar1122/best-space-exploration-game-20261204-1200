// Every sound is synthesised with WebAudio: a low thrust hum, a scan ping, a discovery
// chime, and a slow ambient pad. No audio files, no network — the context starts on the
// first user gesture, and M mutes everything.
export function createAudio() {
  let context = null;
  let master = null;
  let thrustOsc = null;
  let thrustGain = null;
  let padOsc = null;
  let padGain = null;
  let muted = false;

  /** Build the context and the always-on nodes. Call from a user gesture. */
  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      // Thrust: a low sawtooth whose gain follows the throttle.
      thrustOsc = context.createOscillator();
      thrustOsc.type = 'sawtooth';
      thrustOsc.frequency.value = 52;
      thrustGain = context.createGain();
      thrustGain.gain.value = 0;
      thrustOsc.connect(thrustGain);
      thrustGain.connect(master);
      thrustOsc.start();
      // Pad: two detuned sines breathing slowly under everything.
      padOsc = context.createOscillator();
      padOsc.type = 'sine';
      padOsc.frequency.value = 110;
      const padOsc2 = context.createOscillator();
      padOsc2.type = 'sine';
      padOsc2.frequency.value = 164.8;
      padGain = context.createGain();
      padGain.gain.value = 0.045;
      padOsc.connect(padGain);
      padOsc2.connect(padGain);
      padGain.connect(master);
      padOsc.start();
      padOsc2.start();
      const lfo = context.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = context.createGain();
      lfoGain.gain.value = 0.02;
      lfo.connect(lfoGain);
      lfoGain.connect(padGain.gain);
      lfo.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function blip(freq, at, dur, vol, type = 'sine') {
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, context.currentTime + at);
    gain.gain.linearRampToValueAtTime(vol, context.currentTime + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + at + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(context.currentTime + at);
    osc.stop(context.currentTime + at + dur + 0.05);
  }

  return {
    ensure,
    /** Thrust hum follows the throttle, 0..1. */
    setThrust(level) {
      if (!context || !thrustGain) return;
      thrustGain.gain.setTargetAtTime(level * 0.09, context.currentTime, 0.08);
      thrustOsc.frequency.setTargetAtTime(48 + level * 30, context.currentTime, 0.1);
    },
    /** Two-note scan ping. */
    scan() {
      if (!context) return;
      blip(880, 0, 0.35, 0.16);
      blip(1318, 0.09, 0.4, 0.12);
    },
    /** A rising chime when a site is surveyed. */
    discovery() {
      if (!context) return;
      blip(523, 0, 0.5, 0.18);
      blip(659, 0.1, 0.5, 0.18);
      blip(784, 0.2, 0.7, 0.2);
      blip(1046, 0.32, 0.8, 0.14);
    },
    /** A dull thud for a rock strike. */
    hit() {
      if (!context) return;
      blip(90, 0, 0.3, 0.3, 'triangle');
      blip(55, 0.02, 0.35, 0.25, 'sawtooth');
    },
    /** A soft refill shimmer at the station. */
    refuel() {
      if (!context) return;
      blip(392, 0, 0.4, 0.12);
      blip(587, 0.12, 0.5, 0.12);
    },
    /** Toggle mute; returns the new muted state. */
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}

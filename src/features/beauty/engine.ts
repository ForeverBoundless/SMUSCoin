/*
 * The Beauty page's soundtrack and particle field, ported from the old
 * beauty.js. An original phonk loop in F Phrygian, synthesized with Web Audio
 * (no samples), and a canvas of particles that pulse with it.
 *
 * Changes from the old script: everything lives inside one engine that the
 * page can tear down (no global listeners left behind after navigating away),
 * and the sound can be muted.
 */

type Section = 'drop' | 'frenzy' | 'half' | 'build';
type BarEvent = 'cut' | 'stutter' | 'tapeStop' | 'siren' | 'glitch' | null;
type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  colour: string;
  shape: 'square' | 'dot';
};
type Shockwave = { x: number; y: number; radius: number; life: number; power: number; colour: string };

export type BeautyEngine = {
  /** True once the soundtrack is audible. */
  readonly playing: boolean;
  setMuted(muted: boolean): void;
  destroy(): void;
};

const COLOURS = ['#ff43cb', '#70f6ff', '#dfff5a', '#ffb25c', '#986dff', '#ffffff'];
const BPM = 164;
const STEP = 60 / BPM / 4;
const BELL_NOTES = [77, 78, 80, 82, 84, 85, 87, 89]; // F5 up to F6
const _ = null;
// Sixteen steps per riff; each number picks a bell note, null is a rest.
const RIFFS: (number | null)[][] = [
  [0, _, 0, 4, _, _, 3, _, 1, _, 0, _, 4, _, 1, _],
  [7, _, 4, _, 7, _, 5, 4, _, _, 1, _, 0, 1, _, 0],
  [0, 0, _, 0, 3, _, 0, 0, _, 0, 4, _, 3, _, 1, _],
  [4, _, 5, 4, _, 1, _, 0, 4, _, 5, 7, _, 5, 4, 1],
  [7, 7, _, 5, 4, _, 7, _, 7, _, 8, _, 5, 4, _, 1],
];
// Where the kick and 808 hit, with the 808's note (MIDI, around F1).
const BASSLINES: [number, number][][] = [
  [
    [0, 29],
    [3, 29],
    [6, 29],
    [10, 30],
    [13, 29],
  ],
  [
    [0, 29],
    [2, 29],
    [7, 32],
    [8, 29],
    [11, 30],
    [14, 27],
  ],
  [
    [0, 29],
    [5, 29],
    [6, 41],
    [8, 30],
    [12, 34],
    [14, 30],
  ],
  [
    [0, 29],
    [3, 41],
    [4, 29],
    [8, 29],
    [9, 29],
    [11, 36],
    [14, 30],
  ],
];
const SECTIONS: Record<Section, { bars: number }> = {
  drop: { bars: 4 },
  frenzy: { bars: 4 },
  half: { bars: 2 },
  build: { bars: 2 },
};
// Phones only count the end of a tap as permission to play, hence pointerup, touchend and click.
const UNLOCK_EVENTS = [
  'pointerdown',
  'pointerup',
  'click',
  'keydown',
  'touchstart',
  'touchend',
  'wheel',
] as const;

const midiHz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);
const chance = (probability: number) => Math.random() < probability;
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

export function createBeautyEngine({
  canvas,
  glow,
  reduceMotion,
  onPlayingChange,
}: {
  canvas: HTMLCanvasElement;
  glow: HTMLElement;
  reduceMotion: boolean;
  onPlayingChange: (playing: boolean) => void;
}): BeautyEngine {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let particles: Particle[] = [];
  const shockwaves: Shockwave[] = [];
  let visualPulse = 0.16;
  let frame = 0;
  let destroyed = false;
  let muted = false;

  let audio: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let analyserData: Uint8Array<ArrayBuffer> | null = null;
  let noiseBuffer: AudioBuffer;
  let reverbInput: GainNode;
  let delayInput: GainNode;
  let drumBus: GainNode;
  let bassIn: GainNode;
  let duck: GainNode;
  let leadBus: GainNode;
  let sweep: BiquadFilterNode;
  let gate: GainNode;
  let lastBass: { cutter: GainNode; end: number } | null = null;
  let schedulerId: number | null = null;
  let nextAt = 0;
  let step = 0;
  // The arranger: which section is playing and what happens in this bar.
  let section: Section | null = null;
  let barsLeft = 0;
  let barInSection = 0;
  let riff = RIFFS[0]!;
  let line = BASSLINES[0]!;
  let plan: { event: BarEvent; last: boolean; at: number } = { event: null, last: false, at: 4 };
  let playing = false;
  let hasStarted = false;

  function setPlaying(value: boolean) {
    if (playing === value) return;
    playing = value;
    onPlayingChange(value);
  }

  /* Visuals */

  function resize() {
    if (!ctx) return;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const count = reduceMotion ? 0 : Math.min(130, Math.max(56, Math.round((width * height) / 12000)));
    particles = Array.from({ length: count }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.25 + Math.random() * 1.45;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 0.7 + Math.random() * 2.8,
        phase: Math.random() * Math.PI * 2,
        colour: pick(COLOURS),
        shape: Math.random() < 0.34 ? 'square' : 'dot',
      };
    });
  }

  function shockwave(power = 1) {
    shockwaves.push({
      x: width * (0.38 + Math.random() * 0.24),
      y: height * (0.38 + Math.random() * 0.24),
      radius: 12,
      life: 1,
      power,
      colour: pick(COLOURS),
    });
    if (shockwaves.length > 7) shockwaves.shift();
  }

  let lastVisualFrame = 0;
  function draw(timestamp = 0) {
    if (destroyed || !ctx) return;
    frame = requestAnimationFrame(draw);
    if (timestamp - lastVisualFrame < 16) return;
    lastVisualFrame = timestamp;

    // One inexpensive canvas pass: no per-particle blur, shadow, rotate or save/restore.
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(8, 7, 13, 0.3)';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    const energy = 0.35 + visualPulse * 1.1;
    for (const p of particles) {
      p.x += p.vx * energy;
      p.y += p.vy * energy;
      p.phase += 0.024 + energy * 0.012;
      if (p.x < -16) p.x = width + 16;
      else if (p.x > width + 16) p.x = -16;
      if (p.y < -16) p.y = height + 16;
      else if (p.y > height + 16) p.y = -16;
      ctx.globalAlpha = 0.25 + 0.42 * (0.5 + 0.5 * Math.sin(p.phase));
      ctx.fillStyle = p.colour;
      const size = p.size * (1 + visualPulse * 0.7);
      if (p.shape === 'square') ctx.fillRect(p.x, p.y, size * 1.5, size * 1.5);
      else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // A small number of clean expanding rings replaces the expensive glow pass.
    ctx.lineWidth = 1.15;
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const wave = shockwaves[i]!;
      wave.radius += 5 + wave.power * 8;
      wave.life -= 0.035;
      if (wave.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = wave.life * 0.36;
      ctx.strokeStyle = wave.colour;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (analyser && playing) {
      analyserData ??= new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(analyserData);
      let sum = 0;
      const bands = Math.min(12, analyserData.length);
      for (let i = 0; i < bands; i++) sum += analyserData[i]!;
      const level = sum / (bands * 255);
      visualPulse = Math.min(1, visualPulse * 0.76 + level * level * 0.36);
    } else {
      visualPulse *= 0.94;
    }
    glow.style.setProperty('--beauty-pulse', String(0.1 + visualPulse * 0.68));
  }

  /* Audio graph */

  function makeNoiseBuffer(ac: AudioContext) {
    const length = Math.floor(ac.sampleRate * 2);
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function makeImpulse(ac: AudioContext, seconds: number, decay: number) {
    const length = Math.floor(ac.sampleRate * seconds);
    const impulse = ac.createBuffer(2, length, ac.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
    return impulse;
  }

  // Saturation curve. Higher amounts square the wave off and add grit.
  function shaper(ac: AudioContext, amount: number) {
    const node = ac.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) {
      const x = (i * 2) / (curve.length - 1) - 1;
      curve[i] = Math.tanh(amount * x) / Math.tanh(amount);
    }
    node.curve = curve;
    node.oversample = '2x';
    return node;
  }

  function gainNode(value: number, ...targets: AudioNode[]) {
    const node = audio!.createGain();
    node.gain.value = value;
    targets.forEach((target) => node.connect(target));
    return node;
  }

  function filterNode(type: BiquadFilterType, frequency: number, q = 0.7) {
    const node = audio!.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    return node;
  }

  function setupAudio(): AudioContext {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('Web Audio is unavailable.');
    const ac = new Ctor({ latencyHint: 'interactive' });
    audio = ac;
    noiseBuffer = makeNoiseBuffer(ac);

    // Master chain: sweep filter and gate (for filtered builds and sudden cuts),
    // bass boost, saturation, compression, then a hard ceiling to cap the volume.
    sweep = filterNode('lowpass', 20000);
    gate = gainNode(1);
    const shelf = filterNode('lowshelf', 95);
    shelf.gain.value = 2;
    const clip = shaper(ac, 1.6);
    const compressor = ac.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 6;
    compressor.ratio.value = 10;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.12;
    analyser = ac.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.8;
    const output = gainNode(0.75);
    const ceiling = ac.createWaveShaper();
    ceiling.curve = new Float32Array([-0.82, 0, 0.82]);

    const sum = gainNode(0.8, sweep);
    sweep.connect(gate);
    gate.connect(shelf);
    shelf.connect(clip);
    clip.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(output);
    output.connect(ceiling);
    ceiling.connect(ac.destination);

    drumBus = gainNode(0.95, sum);
    leadBus = gainNode(0.9);
    const leadGrit = shaper(ac, 3);
    leadBus.connect(leadGrit);
    leadGrit.connect(gainNode(0.95, sum));

    // All 808 notes share one distortion, and duck briefly under each kick.
    duck = gainNode(1, sum);
    const bassTone = filterNode('lowpass', 1900);
    bassTone.connect(gainNode(0.46, duck));
    const bassDrive = shaper(ac, 5.5);
    bassDrive.connect(bassTone);
    bassIn = gainNode(1, bassDrive);

    reverbInput = gainNode(0.3);
    const convolver = ac.createConvolver();
    convolver.buffer = makeImpulse(ac, 1.3, 3);
    reverbInput.connect(convolver);
    convolver.connect(gainNode(0.32, sum));

    delayInput = gainNode(0.22);
    const delay = ac.createDelay(1);
    delay.delayTime.value = STEP * 3;
    const tone = filterNode('lowpass', 2800);
    const feedback = gainNode(0.34, delay);
    delayInput.connect(delay);
    delay.connect(tone);
    tone.connect(feedback);
    delay.connect(gainNode(0.25, sum));
    return ac;
  }

  /* Instruments */

  function routeVoice(node: AudioNode) {
    node.connect(leadBus);
    node.connect(reverbInput);
  }

  function envelope(gain: GainNode, time: number, peak: number, duration: number, attack = 0.002) {
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
  }

  // A filtered burst of noise: the raw material for drums, crashes and risers.
  function noise(
    time: number,
    peak: number,
    duration: number,
    type: BiquadFilterType,
    frequency: number,
    { to = frequency, pan = 0, q = 0.8, attack = 0.001, out = drumBus, wet = 0 } = {},
  ) {
    const ac = audio!;
    const source = ac.createBufferSource();
    const filter = filterNode(type, frequency, q);
    const gain = ac.createGain();
    const stereo = ac.createStereoPanner();
    source.buffer = noiseBuffer;
    source.loop = true;
    filter.frequency.setValueAtTime(frequency, time);
    if (to !== frequency) filter.frequency.exponentialRampToValueAtTime(to, time + duration);
    stereo.pan.value = pan;
    envelope(gain, time, peak, duration, attack);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(stereo);
    stereo.connect(out);
    if (wet) stereo.connect(gainNode(wet, reverbInput));
    source.start(time, Math.random());
    source.stop(time + duration + 0.03);
  }

  // An oscillator that can slide in pitch.
  function tone(
    time: number,
    from: number,
    to: number,
    duration: number,
    peak: number,
    type: OscillatorType = 'sawtooth',
    out: AudioNode = leadBus,
    pan = 0,
  ) {
    const ac = audio!;
    const oscillator = ac.createOscillator();
    const gain = ac.createGain();
    const stereo = ac.createStereoPanner();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, time);
    if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, time + duration);
    stereo.pan.value = pan;
    envelope(gain, time, peak, duration);
    oscillator.connect(gain);
    gain.connect(stereo);
    stereo.connect(out);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.04);
  }

  function kick(time: number, accent = 1) {
    tone(time, 210, 42, 0.24, 1.15 * accent, 'sine', drumBus);
    noise(time, 0.28 * accent, 0.018, 'highpass', 1800);
    duck.gain.setValueAtTime(0.25, time);
    duck.gain.linearRampToValueAtTime(1, time + 0.11);
    visualPulse = Math.max(visualPulse, 0.98 * accent);
    shockwave(accent);
  }

  // One 808 voice at a time: a new note cuts off the last one.
  function bass(time: number, note: number, duration: number, glideTo: number | null = null) {
    const ac = audio!;
    const oscillator = ac.createOscillator();
    const gain = ac.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(midiHz(note), time);
    if (glideTo !== null) {
      oscillator.frequency.setValueAtTime(midiHz(note), time + duration * 0.45);
      oscillator.frequency.exponentialRampToValueAtTime(midiHz(glideTo), time + duration);
    }
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(1, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.45, time + duration);
    gain.gain.linearRampToValueAtTime(0, time + duration + 0.03);
    oscillator.connect(gain);
    if (lastBass && lastBass.end > time) {
      const cutter = lastBass.cutter.gain;
      cutter.setValueAtTime(1, time - 0.004);
      cutter.linearRampToValueAtTime(0, time + 0.004);
    }
    const cutter = gainNode(1, bassIn);
    gain.connect(cutter);
    lastBass = { cutter, end: time + duration + 0.03 };
    oscillator.start(time);
    oscillator.stop(time + duration + 0.05);
  }

  function clap(time: number, accent = 1) {
    [0, 0.011, 0.023].forEach((offset) =>
      noise(time + offset, 0.75 * accent, 0.045, 'bandpass', 1500, { q: 1.1 }),
    );
    noise(time + 0.03, 0.65 * accent, 0.2, 'bandpass', 1900, { q: 0.7, wet: 0.5 });
    tone(time, 230, 150, 0.11, 0.4 * accent, 'triangle', drumBus);
    visualPulse = Math.max(visualPulse, 0.7 * accent);
  }

  function hat(time: number, accent = 1, open = false, pan = 0) {
    noise(time, (open ? 0.42 : 0.3) * accent, open ? 0.18 : 0.035, 'highpass', open ? 7000 : 8800, { pan });
  }

  // The phonk cowbell: two square waves a clashing interval apart.
  function cowbell(time: number, note: number, accent = 1, pan = 0) {
    const ac = audio!;
    const a = ac.createOscillator();
    const b = ac.createOscillator();
    const filter = filterNode('bandpass', midiHz(note) * 1.6, 1.6);
    const gain = ac.createGain();
    const stereo = ac.createStereoPanner();
    a.type = 'square';
    b.type = 'square';
    a.frequency.value = midiHz(note);
    b.frequency.value = midiHz(note) * 1.482;
    stereo.pan.value = pan;
    envelope(gain, time, 0.5 * accent, 0.2, 0.001);
    a.connect(filter);
    b.connect(filter);
    filter.connect(gain);
    gain.connect(stereo);
    routeVoice(stereo);
    stereo.connect(delayInput);
    a.start(time);
    b.start(time);
    a.stop(time + 0.23);
    b.stop(time + 0.23);
  }

  // A synthesized vocal chop: a buzz pushed through two vowel-like filters.
  function chop(time: number, pitch = 150) {
    const ac = audio!;
    const oscillator = ac.createOscillator();
    const gain = ac.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(pitch * 1.25, time);
    oscillator.frequency.exponentialRampToValueAtTime(pitch * 0.8, time + 0.2);
    envelope(gain, time, 0.75, 0.22, 0.008);
    pick([
      [720, 1150],
      [480, 1900],
      [380, 850],
    ]).forEach((formant) => {
      const filter = filterNode('bandpass', formant, 7);
      oscillator.connect(filter);
      filter.connect(gain);
    });
    routeVoice(gain);
    gain.connect(delayInput);
    oscillator.start(time);
    oscillator.stop(time + 0.26);
  }

  function impact(time: number) {
    tone(time, 110, 27, 1.3, 1.1, 'sine', drumBus);
    noise(time, 0.5, 1.4, 'lowpass', 9000, { to: 180, wet: 0.8 });
    visualPulse = 1;
    shockwave(1.4);
    shockwave(1);
  }

  function riser(time: number, duration: number) {
    noise(time, 0.34, duration, 'bandpass', 250, { to: 9500, q: 2.5, attack: duration * 0.9 });
    tone(time, 90, 1400, duration, 0.12, 'sawtooth');
  }

  function siren(time: number) {
    for (let i = 0; i < 4; i++) {
      tone(
        time + i * STEP * 2,
        i % 2 ? 900 : 620,
        i % 2 ? 620 : 1250,
        STEP * 2,
        0.2,
        'sawtooth',
        leadBus,
        i % 2 ? 0.6 : -0.6,
      );
    }
  }

  function glitch(time: number) {
    for (let i = 0; i < 7; i++) {
      const at = time + (i * STEP) / 3;
      const hz = 120 * Math.pow(2, Math.random() * 5);
      tone(at, hz, hz, STEP / 4, 0.2, 'square', leadBus, Math.random() * 1.6 - 0.8);
    }
  }

  // Sudden silence, then everything snaps back.
  function cut(time: number, duration: number) {
    gate.gain.setValueAtTime(1, time);
    gate.gain.linearRampToValueAtTime(0, time + 0.006);
    gate.gain.setValueAtTime(0, time + duration - 0.004);
    gate.gain.linearRampToValueAtTime(1, time + duration);
  }

  // Rapid-fire repeats that climb in pitch.
  function stutter(time: number, steps: number) {
    const hits = steps * 2;
    const note = pick(BELL_NOTES) - 12;
    for (let i = 0; i < hits; i++) {
      const at = time + (i * STEP) / 2;
      cowbell(at, note + i, 0.7 + (i / hits) * 0.4, i % 2 ? 0.7 : -0.7);
      noise(at, 0.2 + (i / hits) * 0.3, 0.03, 'bandpass', 1800);
      if (i % 2 === 0) kick(at, 0.75);
    }
  }

  // The whole mix winds down like a record being stopped.
  function tapeStop(time: number, duration: number) {
    sweep.frequency.setValueAtTime(12000, time);
    sweep.frequency.exponentialRampToValueAtTime(90, time + duration);
    tone(time, 700, 30, duration, 0.34, 'sawtooth');
  }

  /* Arranger and scheduler */

  function planBar() {
    if (barsLeft === 0) {
      // A build is always followed by a drop; otherwise jump anywhere else.
      const names = Object.keys(SECTIONS) as Section[];
      const next: Section =
        section === null
          ? 'drop'
          : section === 'build'
            ? pick(['drop', 'frenzy'] as const)
            : pick(names.filter((name) => name !== section));
      section = next;
      barsLeft = SECTIONS[next].bars;
      barInSection = 0;
      riff = pick(RIFFS.filter((item) => item !== riff));
      line = pick(BASSLINES.filter((item) => item !== line));
    } else {
      barInSection += 1;
    }
    barsLeft -= 1;
    const last = barsLeft === 0;
    // At most one interruption per bar, and never during a build.
    let event: BarEvent = null;
    if (section !== 'build' && !(section === 'drop' && barInSection === 0)) {
      const roll = Math.random();
      if (roll < 0.16) event = 'cut';
      else if (roll < 0.32) event = 'stutter';
      else if (roll < 0.4) event = 'tapeStop';
      else if (roll < 0.5) event = 'siren';
      else if (roll < 0.62) event = 'glitch';
    }
    plan = { event, last, at: pick([4, 8, 12]) };
  }

  function scheduleStep(s: number, time: number) {
    if (s === 0) {
      planBar();
      // Builds open the filter up bar by bar; everything else is wide open.
      sweep.frequency.setValueAtTime(section === 'build' ? (barInSection ? 1800 : 500) : 20000, time);
      if (section === 'build')
        sweep.frequency.exponentialRampToValueAtTime(barInSection ? 12000 : 1800, time + STEP * 16);
      if (barInSection === 0 && section !== 'build') impact(time);
      if (section === 'build' && barInSection === 0) riser(time, STEP * 31);
    }
    const bar = barInSection;

    if (section === 'build') {
      const every = bar === 0 ? 4 : s < 8 ? 2 : 1;
      if (s % every === 0 && !(plan.last && s >= 14)) clap(time, 0.35 + (bar * 16 + s) / 50);
      const degree = riff[s];
      if (degree != null) cowbell(time, BELL_NOTES[degree % 8]! - 12, 0.9);
      // The silence right before the drop.
      if (plan.last && s === 14) cut(time, STEP * 2);
      return;
    }

    const half = section === 'half';
    const frenzy = section === 'frenzy';

    const hit = half
      ? (
          [
            [0, 29],
            [7, 29],
            [10, 30],
          ] as [number, number][]
        ).find((item) => item[0] === s)
      : line.find((item) => item[0] === s);
    if (hit) {
      const long = half ? STEP * 6 : STEP * (s % 4 === 0 ? 3 : 2.4);
      const slide = chance(half ? 0.7 : 0.35) ? pick([hit[1] + 12, hit[1] + 1, hit[1] - 2]) : null;
      kick(time, s === 0 ? 1.08 : 0.92);
      bass(time, hit[1], long, slide);
    }
    if (frenzy && (s === 14 || s === 15) && chance(0.6)) kick(time, 0.8);

    if (half ? s === 8 : s === 4 || s === 12) clap(time, half ? 1.2 : 1);

    if (frenzy) {
      hat(time, s % 4 === 0 ? 1.1 : 0.75, s % 4 === 2, s % 2 ? 0.6 : -0.6);
      if (chance(0.3)) hat(time + STEP / 2, 0.6, false, Math.random() * 1.6 - 0.8);
    } else if (s % 2 === 0) {
      hat(time, 1, !half && s % 8 === 6, s % 4 ? 0.5 : -0.5);
    }
    // Trap-style rolls that arrive without warning.
    if (s % 4 === 3 && chance(0.14)) {
      for (let i = 1; i < 4; i++) hat(time + (i * STEP) / 4, 0.5 + i * 0.2, false, i % 2 ? 0.8 : -0.8);
    }

    const degree = riff[s];
    if (degree != null) {
      const note = BELL_NOTES[degree % 8]! - (half ? 12 : 0);
      cowbell(time, note, s % 4 === 0 ? 1.1 : 0.85, Math.sin(s * 0.9) * 0.5);
      if (frenzy && bar >= 2) cowbell(time + STEP / 2, note + 12, 0.4, -Math.sin(s * 0.9) * 0.7);
    }

    if ((s === 0 && bar % 2 === 1) || (s === 10 && chance(0.25))) chop(time, pick([110, 147, 165, 220]));

    if (s === plan.at) {
      if (plan.event === 'cut') cut(time, STEP * pick([1, 2, 3]));
      if (plan.event === 'siren') siren(time);
      if (plan.event === 'glitch') glitch(time);
    }
    if (s === 12 && plan.event === 'stutter') stutter(time, 4);
    if (s === 12 && plan.event === 'tapeStop') tapeStop(time, STEP * 3.8);
  }

  function scheduler() {
    if (!audio || !playing) return;
    while (nextAt < audio.currentTime + 0.19) {
      scheduleStep(step, nextAt);
      nextAt += STEP;
      step = (step + 1) % 16;
    }
  }

  function stopScheduler() {
    if (schedulerId !== null) window.clearInterval(schedulerId);
    schedulerId = null;
  }

  function removeUnlock() {
    UNLOCK_EVENTS.forEach((name) => window.removeEventListener(name, unlockAudio));
  }

  async function wakeAudio(): Promise<boolean> {
    if (destroyed || muted) return false;
    if (playing && audio?.state === 'running') return true;
    try {
      const ac = audio ?? setupAudio();
      // Blocked autoplay leaves this pending, so each new input has to call it again.
      await ac.resume();
      // The page may have been left, or the sound muted, while waiting.
      if (destroyed) return false;
      if (muted) {
        void ac.suspend().catch(() => {});
        return false;
      }
      if (ac.state !== 'running') return false;
      if (playing) return true;
      hasStarted = true;
      step = 0;
      section = null;
      barsLeft = 0;
      lastBass = null;
      nextAt = ac.currentTime + 0.055;
      // Clear any cut or filter sweep left over from before the tab was hidden.
      gate.gain.cancelScheduledValues(0);
      gate.gain.setValueAtTime(1, ac.currentTime);
      sweep.frequency.cancelScheduledValues(0);
      sweep.frequency.setValueAtTime(20000, ac.currentTime);
      duck.gain.cancelScheduledValues(0);
      duck.gain.setValueAtTime(1, ac.currentTime);
      setPlaying(true);
      if (schedulerId === null) schedulerId = window.setInterval(scheduler, 22);
      removeUnlock();
      return true;
    } catch (error) {
      console.warn('The Beauty audio engine could not start:', error);
      return false;
    }
  }

  function pause() {
    stopScheduler();
    setPlaying(false);
    if (audio) void audio.suspend().catch(() => {});
  }

  function unlockAudio() {
    void wakeAudio();
  }

  function onVisibility() {
    if (!audio || !hasStarted) return;
    if (document.hidden) pause();
    else void wakeAudio();
  }

  // Autoplay is attempted; browsers that block it start the same soundtrack on first input.
  UNLOCK_EVENTS.forEach((name) => window.addEventListener(name, unlockAudio, { passive: true }));
  void wakeAudio();
  document.addEventListener('visibilitychange', onVisibility);
  resize();
  window.addEventListener('resize', resize, { passive: true });
  if (!reduceMotion) frame = requestAnimationFrame(draw);

  return {
    get playing() {
      return playing;
    },
    setMuted(value: boolean) {
      muted = value;
      if (value) pause();
      else void wakeAudio();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      stopScheduler();
      removeUnlock();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      setPlaying(false);
      if (audio) void audio.close().catch(() => {});
      audio = null;
    },
  };
}

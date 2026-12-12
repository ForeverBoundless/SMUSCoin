(() => {
  "use strict";

  const canvas = document.getElementById("particleField");
  const ctx = canvas && canvas.getContext("2d");
  const beatGlow = document.getElementById("beatGlow");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const colours = ["#ff43cb", "#70f6ff", "#dfff5a", "#ffb25c", "#986dff", "#ffffff"];
  // F-minor cowbell notes and a repeating 16-step motif give the loop a darker drift-phonk identity.
  const bellScale = [698.46, 830.61, 932.33, 1046.5, 1244.51, 1396.91];
  const cowbellPattern = [0, 0, 3, 2, 4, 3, 1, 0, 4, 3, 2, 5, 3, 2, 1, 0];
  const bassNotes = [29, 29, 31, 29, 32, 29, 34, 32, 27, 29, 32, 31, 34, 32, 29, 27];

  let width = 0, height = 0, dpr = 1;
  let particles = [], shockwaves = [], visualPulse = 0.16;
  let audio = null, analyser = null, analyserData = null, noiseBuffer = null;
  let dryBus = null, reverbInput = null, delayInput = null;
  let schedulerId = null, nextAt = 0, step = 0, bar = 0, bpm = 168;
  let playing = false, hasStarted = false, starting = false;

  function resize() {
    if (!canvas || !ctx) return;
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = reduceMotion ? 0 : Math.min(130, Math.max(56, Math.round(width * height / 12000)));
    particles = Array.from({ length: count }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.25 + Math.random() * 1.45;
      return {x:Math.random()*width,y:Math.random()*height,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,size:.7+Math.random()*2.8,phase:Math.random()*Math.PI*2,colour:colours[Math.floor(Math.random()*colours.length)],rotation:Math.random()*Math.PI*2,spin:(Math.random()-.5)*.07,shape:Math.random()<.34?"square":"dot"};
    });
  }

  function shockwave(power = 1) {
    shockwaves.push({x:width*(.38+Math.random()*.24),y:height*(.38+Math.random()*.24),radius:12,life:1,power,colour:colours[Math.floor(Math.random()*colours.length)]});
    if (shockwaves.length > 7) shockwaves.shift();
  }

  let lastVisualFrame = 0;
  function draw(timestamp = 0) {
    if (!ctx || reduceMotion) return;
    if (timestamp - lastVisualFrame < 16) {
      requestAnimationFrame(draw);
      return;
    }
    lastVisualFrame = timestamp;

    // One inexpensive canvas pass: no per-particle blur, shadow, rotate or save/restore.
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(8, 7, 13, 0.3)";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    const energy = 0.35 + visualPulse * 1.1;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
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
      if (p.shape === "square") {
        ctx.fillRect(p.x, p.y, size * 1.5, size * 1.5);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // A small number of clean expanding rings replaces the expensive glow pass.
    ctx.lineWidth = 1.15;
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const wave = shockwaves[i];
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
    ctx.globalCompositeOperation = "source-over";

    if (analyser && playing) {
      if (!analyserData) analyserData = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(analyserData);
      let sum = 0;
      const bands = Math.min(12, analyserData.length);
      for (let i = 0; i < bands; i++) sum += analyserData[i];
      visualPulse = Math.min(1, visualPulse * 0.76 + (sum / (bands * 255)) * 0.52);
    } else {
      visualPulse *= 0.94;
    }
    if (beatGlow) beatGlow.style.setProperty("--beauty-pulse", String(0.1 + visualPulse * 0.68));
    requestAnimationFrame(draw);
  }

  function makeNoiseBuffer() {
    const length = Math.floor(audio.sampleRate * 1.1);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (.72 + Math.random() * .28);
    return buffer;
  }

  function makeImpulse(seconds = 2.35, decay = 3.2) {
    const length = Math.floor(audio.sampleRate * seconds);
    const impulse = audio.createBuffer(2, length, audio.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay) * (channel ? .96 : 1);
    }
    return impulse;
  }

  function makeDistortion() {
    const shaper = audio.createWaveShaper();
    const curve = new Float32Array(4096);
    const amount = 25;
    for (let i = 0; i < curve.length; i++) {
      const x = i * 2 / (curve.length - 1) - 1;
      curve[i] = (1 + amount) * x / (1 + amount * Math.abs(x));
    }
    shaper.curve = curve;
    shaper.oversample = "4x";
    return shaper;
  }

  function setupAudio() {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) throw new Error("Web Audio is unavailable.");
    audio = new AudioContextCtor({ latencyHint: "interactive" });
    noiseBuffer = makeNoiseBuffer();
    dryBus = audio.createGain(); dryBus.gain.value = 0.9;
    reverbInput = audio.createGain(); reverbInput.gain.value = 0.34;
    delayInput = audio.createGain(); delayInput.gain.value = 0.16;

    // Keep the spacious tail, but use a shorter impulse to reduce DSP overhead.
    const convolver = audio.createConvolver(); convolver.buffer = makeImpulse(1.5, 2.7);
    const reverbReturn = audio.createGain(); reverbReturn.gain.value = 0.34;
    reverbInput.connect(convolver); convolver.connect(reverbReturn);

    const delay = audio.createDelay(1.2); delay.delayTime.value = 0.205;
    const feedbackFilter = audio.createBiquadFilter(); feedbackFilter.type = "lowpass"; feedbackFilter.frequency.value = 3600;
    const feedback = audio.createGain(); feedback.gain.value = 0.2;
    const delayReturn = audio.createGain(); delayReturn.gain.value = 0.2;
    delayInput.connect(delay); delay.connect(feedbackFilter); feedbackFilter.connect(feedback); feedback.connect(delay);
    delay.connect(delayReturn);

    const mix = audio.createGain(); mix.gain.value = 0.92;
    dryBus.connect(mix); reverbReturn.connect(mix); delayReturn.connect(mix);

    // A controlled low shelf adds weight to the 808s without simply turning up the master.
    const bassShelf = audio.createBiquadFilter();
    bassShelf.type = "lowshelf";
    bassShelf.frequency.value = 112;
    bassShelf.gain.value = 8.5;

    const shaper = makeDistortion();
    const compressor = audio.createDynamicsCompressor();
    compressor.threshold.value = -19;
    compressor.knee.value = 12;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;
    analyser = audio.createAnalyser(); analyser.fftSize = 128; analyser.smoothingTimeConstant = 0.8;
    const output = audio.createGain(); output.gain.value = 0.34;

    mix.connect(bassShelf);
    bassShelf.connect(shaper);
    shaper.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(output);
    output.connect(audio.destination);
  }

  function routeVoice(node) {
    node.connect(dryBus);
    node.connect(reverbInput);
    node.connect(delayInput);
  }

  function envelope(gain, time, peak, duration, attack = .003) {
    gain.gain.cancelScheduledValues(time);
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), time + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
  }

  function noise(time, peak, duration, filterType, frequency, pan = 0, q = .8) {
    const source = audio.createBufferSource(), filter = audio.createBiquadFilter();
    const gain = audio.createGain(), stereo = audio.createStereoPanner();
    source.buffer = noiseBuffer;
    source.playbackRate.setValueAtTime(.8 + Math.random() * .8, time);
    filter.type = filterType; filter.frequency.setValueAtTime(frequency, time); filter.Q.value = q;
    stereo.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), time);
    envelope(gain, time, peak, duration, .001);
    source.connect(filter); filter.connect(gain); gain.connect(stereo); routeVoice(stereo);
    source.start(time); source.stop(time + duration + .025);
  }

  function tone(time, frequency, duration, peak, type = "sawtooth", pan = 0, cutoff = 4200) {
    const oscillator = audio.createOscillator(), filter = audio.createBiquadFilter();
    const gain = audio.createGain(), stereo = audio.createStereoPanner();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, time);
    filter.type = "lowpass"; filter.frequency.setValueAtTime(cutoff, time); filter.Q.value = .85;
    stereo.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), time);
    envelope(gain, time, peak, duration, .002);
    oscillator.connect(filter); filter.connect(gain); gain.connect(stereo); routeVoice(stereo);
    oscillator.start(time); oscillator.stop(time + duration + .04);
  }

  const midiHz = note => 440 * Math.pow(2, (note - 69) / 12);

  function kick(time, accent = 1) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const filter = audio.createBiquadFilter();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(190, time);
    oscillator.frequency.exponentialRampToValueAtTime(32, time + 0.2);
    filter.type = "lowpass";
    filter.frequency.value = 160;
    envelope(gain, time, 1.04 * accent, 0.27, 0.0015);
    oscillator.connect(filter);
    filter.connect(gain);
    // Keep the kick/sub mono and dry so the low end stays tight and cheap to render.
    gain.connect(dryBus);
    oscillator.start(time);
    oscillator.stop(time + 0.32);
    noise(time, 0.1 * accent, 0.02, "highpass", 2500, 0, 0.5);
    visualPulse = Math.max(visualPulse, 0.98 * accent);
    shockwave(accent);
  }

  function bass(time, midiNote, duration = 0.46, glideTo = null, accent = 1) {
    const sub = audio.createOscillator();
    const grit = audio.createOscillator();
    const gritFilter = audio.createBiquadFilter();
    const subGain = audio.createGain();
    const gritGain = audio.createGain();
    const startHz = midiHz(midiNote);

    sub.type = "sine";
    grit.type = "sawtooth";
    sub.frequency.setValueAtTime(startHz, time);
    grit.frequency.setValueAtTime(startHz * 2, time);
    if (glideTo !== null) {
      const target = midiHz(glideTo);
      const glideTime = time + Math.min(0.24, duration * 0.58);
      sub.frequency.exponentialRampToValueAtTime(target, glideTime);
      grit.frequency.exponentialRampToValueAtTime(target * 2, glideTime);
    }

    gritFilter.type = "lowpass";
    gritFilter.frequency.setValueAtTime(300, time);
    gritFilter.Q.value = 1.25;
    envelope(subGain, time, 0.96 * accent, duration, 0.008);
    envelope(gritGain, time, 0.26 * accent, Math.min(0.24, duration), 0.004);

    sub.connect(subGain);
    grit.connect(gritFilter);
    gritFilter.connect(gritGain);
    subGain.connect(dryBus);
    gritGain.connect(dryBus);

    sub.start(time);
    grit.start(time);
    sub.stop(time + duration + 0.05);
    grit.stop(time + duration + 0.05);
  }

  function snare(time, accent = 1, pan = 0) {
    noise(time, .49 * accent, .18, "bandpass", 2050, pan, .82);
    noise(time + .012, .24 * accent, .13, "highpass", 5100, pan * -.65, .65);
    tone(time, 178, .14, .24 * accent, "triangle", pan, 760);
    noise(time + .03, .19 * accent, .12, "bandpass", 1450, pan * .5, 1);
    visualPulse = Math.max(visualPulse, .72 * accent);
    if (accent > .9) shockwave(.6);
  }

  function hat(time, accent = 1, open = false, pan = 0) {
    noise(time, (open ? .18 : .095) * accent, open ? .2 : .048, "highpass", open ? 6200 : 7900, pan, .55);
  }

  function cowbell(time, frequency, accent = 1, pan = 0) {
    const a = audio.createOscillator(), b = audio.createOscillator();
    const filter = audio.createBiquadFilter(), gain = audio.createGain(), stereo = audio.createStereoPanner();
    a.type = "square"; b.type = "square";
    a.detune.setValueAtTime(-5, time); b.detune.setValueAtTime(8, time);
    a.frequency.setValueAtTime(frequency, time); b.frequency.setValueAtTime(frequency * 1.487, time);
    filter.type = "bandpass"; filter.frequency.setValueAtTime(1750 + frequency * .29, time); filter.Q.value = 2.05;
    stereo.pan.setValueAtTime(pan, time);
    envelope(gain, time, .25 * accent, .16, .0012);
    a.connect(filter); b.connect(filter); filter.connect(gain); gain.connect(stereo);
    // Keep the cowbell sharp and forward; only a little reverb softens the edges.
    stereo.connect(dryBus); stereo.connect(reverbInput);
    a.start(time); b.start(time); a.stop(time + .19); b.stop(time + .19);
  }

  function scratch(time, accent = 1) {
    const oscillator = audio.createOscillator(), filter = audio.createBiquadFilter();
    const gain = audio.createGain(), stereo = audio.createStereoPanner();
    oscillator.type = "sawtooth";
    oscillator.frequency.setValueAtTime(1600 + Math.random() * 800, time);
    oscillator.frequency.exponentialRampToValueAtTime(150 + Math.random() * 80, time + .17);
    oscillator.frequency.exponentialRampToValueAtTime(900 + Math.random() * 500, time + .27);
    filter.type = "bandpass"; filter.frequency.setValueAtTime(2100, time);
    filter.frequency.exponentialRampToValueAtTime(500, time + .28); filter.Q.value = 2.4;
    stereo.pan.setValueAtTime((Math.random() - .5) * 1.4, time);
    envelope(gain, time, .13 * accent, .3, .002);
    oscillator.connect(filter); filter.connect(gain); gain.connect(stereo); routeVoice(stereo);
    oscillator.start(time); oscillator.stop(time + .33);
  }

  function laser(time) {
    tone(time, 1300, .22, .15, "sawtooth", (Math.random() - .5) * 1.6, 2600);
    tone(time + .015, 74, .18, .12, "square", (Math.random() - .5) * 1.6, 900);
  }

  function hatRoll(time, count = 6) {
    for (let i = 0; i < count; i++) hat(time + i * .027, .55 + Math.random() * .55, i === count - 1, (Math.random() - .5) * 1.7);
  }

  function scheduleStep(s, time, currentBar) {
    const kicks = currentBar % 4 === 3 ? [0,3,6,8,10,12,14,15] : [0,3,6,8,11,14];
    if (kicks.includes(s)) kick(time, s === 0 || s === 8 ? 1.08 : .82 + Math.random() * .16);
    if (s === 4 || s === 12) snare(time, s === 4 ? 1 : .88 + Math.random() * .12, s === 4 ? -.08 : .08);
    if (s === 15 && currentBar % 2 === 1) snare(time, .48, .2);

    if (s % 2 === 0) hat(time, .72 + Math.random() * .35, s === 6 || s === 14, (Math.random() - .5) * 1.4);
    else if (Math.random() < .42) hat(time, .46, false, (Math.random() - .5) * 1.8);

    if ([0,3,6,8,11,14].includes(s)) {
      const midi = bassNotes[(currentBar * 3 + s) % bassNotes.length];
      const next = bassNotes[(currentBar * 3 + s + 2) % bassNotes.length];
      bass(time, midi, s === 3 || s === 6 || s === 14 ? .31 : .46, Math.random() < .78 ? next : null, s === 0 || s === 8 ? 1 : .84);
    }

    // Repeating minor-key cowbell phrases replace the old random-note melody.
    const bells = currentBar % 2 === 0 ? [0,2,3,6,8,10,11,14] : [0,2,5,6,8,11,13,14,15];
    if (bells.includes(s)) {
      const degree = cowbellPattern[(s + currentBar * 2) % cowbellPattern.length];
      const accent = s % 4 === 0 ? 1.12 : .88;
      cowbell(time, bellScale[degree], accent, Math.sin(s * .85) * .62);
      if ([3,11,15].includes(s) && currentBar % 2 === 1) {
        cowbell(time + .065, bellScale[(degree + 2) % bellScale.length], .44, -Math.sin(s * .85) * .48);
      }
    }

    if (s === 7 && currentBar % 2 === 0) hatRoll(time + .012, 4);
    if (s === 15 && currentBar % 4 === 3) {
      hatRoll(time + .008, 8);
      scratch(time + .01, 1.15);
      laser(time + .035);
    }
    if (currentBar % 4 === 3 && s === 12) scratch(time + .025, .9);
    if (Math.random() < .018) laser(time + .01);
    if (Math.random() < .012) scratch(time + .015, .65);
  }

  function scheduler() {
    if (!audio || !playing) return;
    while (nextAt < audio.currentTime + .19) {
      if (step === 0) {
        const tempos = [160, 164, 168, 172, 176];
        bpm = tempos[Math.floor(Math.random() * tempos.length)];
      }
      scheduleStep(step, nextAt, bar);
      nextAt += 60 / bpm / 4;
      step += 1;
      if (step >= 16) { step = 0; bar += 1; }
    }
  }

  function startScheduler() {
    if (schedulerId !== null) return;
    schedulerId = window.setInterval(scheduler, 22);
  }

  async function wakeAudio() {
    if (playing && audio && audio.state === "running") return true;
    if (starting) return false;
    starting = true;
    try {
      if (!audio) setupAudio();
      await audio.resume();
      if (audio.state !== "running") return false;
      playing = true;
      hasStarted = true;
      step = 0; bar = 0; nextAt = audio.currentTime + .055;
      startScheduler();
      ["pointerdown","keydown","touchstart","wheel"].forEach(name => window.removeEventListener(name, unlockAudio));
      return true;
    } catch (error) {
      console.warn("The Beauty audio engine could not start:", error);
      return false;
    } finally {
      starting = false;
    }
  }

  function unlockAudio() { wakeAudio(); }
  ["pointerdown","keydown","touchstart","wheel"].forEach(name => window.addEventListener(name, unlockAudio, { passive: true }));

  // Autoplay is attempted; browsers that block it start the same soundtrack on first input.
  wakeAudio();

  document.addEventListener("visibilitychange", () => {
    if (!audio || !hasStarted) return;
    if (document.hidden) {
      if (schedulerId !== null) { window.clearInterval(schedulerId); schedulerId = null; }
      playing = false;
      audio.suspend().catch(() => {});
    } else {
      wakeAudio();
    }
  });

  window.addEventListener("pagehide", () => {
    if (schedulerId !== null) window.clearInterval(schedulerId);
    if (audio) audio.close().catch(() => {});
  });

  resize();
  window.addEventListener("resize", resize, { passive: true });
  if (!reduceMotion) requestAnimationFrame(draw);
})();
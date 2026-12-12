(() => {
  "use strict";

  const canvas = document.getElementById("particleField");
  const ctx = canvas && canvas.getContext("2d");
  const beatGlow = document.getElementById("beatGlow");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const colours = ["#ff43cb", "#70f6ff", "#dfff5a", "#ffb25c", "#986dff", "#ffffff"];
  const bellScale = [440, 466.16, 523.25, 587.33, 659.25, 698.46, 783.99, 880, 932.33, 1046.5];
  const bassNotes = [33, 33, 34, 33, 36, 33, 38, 36, 31, 33, 36, 34, 38, 36, 33, 31];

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
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = reduceMotion ? 0 : Math.min(460, Math.max(90, Math.round(width * height / 2600)));
    particles = Array.from({ length: count }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.25 + Math.random() * 1.45;
      return {x:Math.random()*width,y:Math.random()*height,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,size:.7+Math.random()*2.8,phase:Math.random()*Math.PI*2,colour:colours[Math.floor(Math.random()*colours.length)],rotation:Math.random()*Math.PI*2,spin:(Math.random()-.5)*.07,shape:Math.random()<.34?"square":"dot"};
    });
  }

  function shockwave(power = 1) {
    shockwaves.push({x:width*(.38+Math.random()*.24),y:height*(.38+Math.random()*.24),radius:12,life:1,power,colour:colours[Math.floor(Math.random()*colours.length)]});
    if (shockwaves.length > 18) shockwaves.shift();
  }

  function draw() {
    if (!ctx || reduceMotion) return;
    ctx.fillStyle = "rgba(8, 7, 13, 0.21)";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    const energy = 0.2 + visualPulse * 1.8;

    for (const p of particles) {
      p.x += p.vx * (.6 + energy * 1.35);
      p.y += p.vy * (.6 + energy * 1.35);
      p.phase += .018 + energy * .025;
      p.rotation += p.spin * (.7 + energy);
      if (p.x < -24) p.x = width + 24;
      if (p.x > width + 24) p.x = -24;
      if (p.y < -24) p.y = height + 24;
      if (p.y > height + 24) p.y = -24;
      const alpha = .2 + .52 * (.5 + .5 * Math.sin(p.phase));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.colour;
      ctx.strokeStyle = p.colour;
      ctx.shadowBlur = 10 + energy * 17;
      ctx.shadowColor = p.colour;
      if (p.shape === "square") {
        const side = p.size * (1 + visualPulse * 1.7);
        ctx.fillRect(-side/2, -side/2, side, side);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1 + visualPulse * 1.2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = alpha * .32;
      ctx.lineWidth = .6 + p.size * .35;
      ctx.beginPath();
      ctx.moveTo(-p.vx * 8, -p.vy * 8);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const wave = shockwaves[i];
      wave.radius += 4 + wave.power * 13;
      wave.life -= .022;
      ctx.save();
      ctx.globalAlpha = Math.max(0, wave.life) * .55;
      ctx.strokeStyle = wave.colour;
      ctx.shadowBlur = 24;
      ctx.shadowColor = wave.colour;
      ctx.lineWidth = 1 + wave.life * 3;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (wave.life <= 0) shockwaves.splice(i, 1);
    }

    if (visualPulse > .42) {
      ctx.save();
      ctx.globalAlpha = .025 + visualPulse * .06;
      ctx.strokeStyle = "#a5faff";
      ctx.lineWidth = .7;
      for (let i = 0; i < particles.length; i += 8) {
        const a = particles[i];
        for (let j = i + 3; j < Math.min(i + 20, particles.length); j += 4) {
          const b = particles[j], dx = a.x - b.x, dy = a.y - b.y;
          if (dx * dx + dy * dy < 72 * 72) {
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); break;
          }
        }
      }
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";

    if (analyser && playing) {
      if (!analyserData) analyserData = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(analyserData);
      const bands = Math.min(18, analyserData.length);
      let sum = 0;
      for (let i = 0; i < bands; i++) sum += analyserData[i];
      visualPulse = Math.min(1, visualPulse * .72 + (sum / (bands * 255)) * .62);
    } else {
      visualPulse *= .94;
    }
    if (beatGlow) beatGlow.style.setProperty("--beauty-pulse", String(.1 + visualPulse * .72));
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
    const amount = 17;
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
    dryBus = audio.createGain(); dryBus.gain.value = .86;
    reverbInput = audio.createGain(); reverbInput.gain.value = .42;
    delayInput = audio.createGain(); delayInput.gain.value = .2;

    const convolver = audio.createConvolver(); convolver.buffer = makeImpulse();
    const reverbReturn = audio.createGain(); reverbReturn.gain.value = .42;
    reverbInput.connect(convolver); convolver.connect(reverbReturn);

    const delay = audio.createDelay(1.2); delay.delayTime.value = .205;
    const feedbackFilter = audio.createBiquadFilter(); feedbackFilter.type = "lowpass"; feedbackFilter.frequency.value = 3800;
    const feedback = audio.createGain(); feedback.gain.value = .24;
    const delayReturn = audio.createGain(); delayReturn.gain.value = .23;
    delayInput.connect(delay); delay.connect(feedbackFilter); feedbackFilter.connect(feedback); feedback.connect(delay);
    delay.connect(delayReturn);

    const mix = audio.createGain(); mix.gain.value = .95;
    dryBus.connect(mix); reverbReturn.connect(mix); delayReturn.connect(mix);
    const shaper = makeDistortion();
    const compressor = audio.createDynamicsCompressor();
    compressor.threshold.value = -21; compressor.knee.value = 14; compressor.ratio.value = 14;
    compressor.attack.value = .003; compressor.release.value = .16;
    analyser = audio.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = .76;
    const output = audio.createGain(); output.gain.value = .48;
    mix.connect(shaper); shaper.connect(compressor); compressor.connect(analyser);
    analyser.connect(output); output.connect(audio.destination);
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
    const oscillator = audio.createOscillator(), gain = audio.createGain(), filter = audio.createBiquadFilter();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(158, time);
    oscillator.frequency.exponentialRampToValueAtTime(39, time + .19);
    filter.type = "lowpass"; filter.frequency.value = 180;
    envelope(gain, time, .82 * accent, .245, .0015);
    oscillator.connect(filter); filter.connect(gain); routeVoice(gain);
    oscillator.start(time); oscillator.stop(time + .28);
    noise(time, .12 * accent, .022, "highpass", 2400, (Math.random() - .5) * .18, .5);
    visualPulse = Math.max(visualPulse, .95 * accent);
    shockwave(accent);
  }

  function bass(time, midiNote, duration = .43, glideTo = null, accent = 1) {
    const sub = audio.createOscillator(), grit = audio.createOscillator();
    const filter = audio.createBiquadFilter(), gain = audio.createGain(), stereo = audio.createStereoPanner();
    const startHz = midiHz(midiNote);
    sub.type = "sine"; grit.type = "sawtooth";
    sub.frequency.setValueAtTime(startHz, time); grit.frequency.setValueAtTime(startHz * 2, time);
    if (glideTo !== null) {
      const target = midiHz(glideTo);
      sub.frequency.exponentialRampToValueAtTime(target, time + Math.min(.22, duration * .55));
      grit.frequency.exponentialRampToValueAtTime(target * 2, time + Math.min(.22, duration * .55));
    }
    filter.type = "lowpass"; filter.frequency.setValueAtTime(155, time); filter.Q.value = 1.1;
    stereo.pan.setValueAtTime((Math.random() - .5) * .24, time);
    envelope(gain, time, .78 * accent, duration, .008);
    sub.connect(gain); grit.connect(filter); filter.connect(gain); gain.connect(stereo); routeVoice(stereo);
    sub.start(time); grit.start(time); sub.stop(time + duration + .05); grit.stop(time + duration + .05);
  }

  function snare(time, accent = 1, pan = 0) {
    noise(time, .42 * accent, .19, "bandpass", 1900, pan, .72);
    noise(time + .014, .2 * accent, .14, "highpass", 4800, pan * -.65, .6);
    tone(time, 185, .15, .22 * accent, "triangle", pan, 700);
    noise(time + .034, .16 * accent, .13, "bandpass", 1300, pan * .5, .9);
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
    a.frequency.setValueAtTime(frequency, time); b.frequency.setValueAtTime(frequency * 1.503, time);
    filter.type = "bandpass"; filter.frequency.setValueAtTime(1550 + frequency * .24, time); filter.Q.value = 1.2;
    stereo.pan.setValueAtTime(pan, time);
    envelope(gain, time, .19 * accent, .2, .0015);
    a.connect(filter); b.connect(filter); filter.connect(gain); gain.connect(stereo); routeVoice(stereo);
    a.start(time); b.start(time); a.stop(time + .23); b.stop(time + .23);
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
    const kicks = currentBar % 4 === 3 ? [0,3,6,8,10,13,14] : [0,3,7,8,11,14];
    if (kicks.includes(s)) kick(time, s === 0 || s === 8 ? 1 : .74 + Math.random() * .18);
    if (s === 4 || s === 12) snare(time, s === 4 ? 1 : .88 + Math.random() * .12, s === 4 ? -.08 : .08);
    if (s === 15 && currentBar % 2 === 1) snare(time, .48, .2);

    if (s % 2 === 0) hat(time, .72 + Math.random() * .35, s === 6 || s === 14, (Math.random() - .5) * 1.4);
    else if (Math.random() < .28) hat(time, .38, false, (Math.random() - .5) * 1.8);

    if ([0,6,8,11,14].includes(s)) {
      const midi = bassNotes[(currentBar * 3 + s) % bassNotes.length];
      const next = bassNotes[(currentBar * 3 + s + 2) % bassNotes.length];
      bass(time, midi, s === 6 || s === 14 ? .31 : .46, Math.random() < .72 ? next : null, s === 0 || s === 8 ? 1 : .78);
    }

    const bells = currentBar % 2 === 0 ? [0,2,3,6,8,10,11,14] : [0,2,5,6,8,11,13,14,15];
    if (bells.includes(s) && Math.random() < .9) {
      const degree = (s * 3 + currentBar * 2 + Math.floor(Math.random() * 3)) % bellScale.length;
      cowbell(time, bellScale[degree] * (Math.random() < .16 ? 2 : 1), s % 4 === 0 ? 1 : .72, Math.sin(s * .85) * .82);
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
import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DisclosureBar } from '@/app/layout/DisclosureBar';
import { Header } from '@/app/layout/Header';
import brandUrl from '@/assets/brand.png';
import { createBeautyEngine, type BeautyEngine } from './engine';
import './beauty.css';

/** The Easter egg behind the brand image: the portrait, spinning, with an original beat. */
export function BeautyPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BeautyEngine | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const engine = createBeautyEngine({
      canvas: canvasRef.current!,
      glow: glowRef.current!,
      reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      onPlayingChange: setPlaying,
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const previous = document.title;
    document.title = 'SMUSCoin — Beauty';
    return () => {
      document.title = previous;
    };
  }, []);

  function toggleSound() {
    // Before the sound has started, this button starts it rather than muting.
    const next = !muted && playing;
    setMuted(next);
    engineRef.current?.setMuted(next);
  }

  return (
    <div className="beauty-page">
      <div className="beauty-ambient" aria-hidden />
      <div className="beauty-grid" aria-hidden />
      <div className="beauty-beat-glow" ref={glowRef} aria-hidden />
      <canvas className="beauty-particles" ref={canvasRef} aria-hidden />
      <div className="beauty-scanlines" aria-hidden />
      <div className="beauty-vignette" aria-hidden />

      <div className="relative z-10">
        <DisclosureBar />
        <Header />
      </div>

      <main className="beauty-stage" aria-label="Beauty: an audiovisual Easter egg">
        <div className="beauty-visual">
          <div className="beauty-orbit" aria-hidden />
          <div className="beauty-orbit beauty-orbit--inner" aria-hidden />
          <div className="beauty-image-shell">
            <img src={brandUrl} alt="SMUSCoin" />
          </div>
        </div>
      </main>

      <button
        type="button"
        onClick={toggleSound}
        className="fixed right-4 bottom-4 z-10 inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-black/55 px-4 font-mono text-xs tracking-[0.08em] text-white uppercase backdrop-blur hover:bg-black/70"
      >
        {muted ? <VolumeX aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}
        {muted ? 'Turn sound on' : playing ? 'Mute' : 'Play sound'}
      </button>
    </div>
  );
}

import { Link } from 'react-router';
import { Disclaimer } from './Disclaimer';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6">
        <Disclaimer />
        <div className="mt-6 flex flex-col gap-3 font-mono text-[11px] tracking-[0.08em] text-muted sm:flex-row sm:items-center sm:justify-between">
          <p className="font-medium text-ink">
            SMUS<span className="text-lime">COIN</span> <span className="text-lime">·</span> VIVAT
            SMUSCOINITAS
          </p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/rules" className="hover:text-ink">
              RULES
            </Link>
            <a
              href="https://github.com/ForeverBoundless/SMUSCoin"
              className="hover:text-ink"
              rel="noreferrer"
            >
              SOURCE
            </a>
            <span>
              IMAGINARY MARKETS DIVISION <span className="text-faint">© 2026</span>
            </span>
          </nav>
        </div>
      </div>
    </footer>
  );
}

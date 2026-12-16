/** The lime bar at the top of every page. */
export function DisclosureBar() {
  return (
    <div className="flex items-center justify-center gap-2.5 bg-lime px-3 py-2 text-center font-mono text-[10px] font-medium sm:text-[11px] tracking-[0.08em] text-lime-ink">
      <span
        aria-hidden
        className="inline-block size-[7px] shrink-0 rounded-full bg-[#4d913d] motion-safe:animate-pulse-dot"
      />
      Play money only. SmusBucks have no real-world value.
    </div>
  );
}

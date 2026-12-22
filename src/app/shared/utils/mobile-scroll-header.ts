/**
 * Tracks vertical scroll direction so mobile headers can hide while scrolling
 * down and reappear immediately as soon as the user scrolls back up.
 */
export class MobileScrollHeaderController {
  hidden = false;
  private lastScrollTop = 0;

  constructor(
    private readonly hideThreshold = 64,
    private readonly showDelta = 4,
    private readonly hideDelta = 8,
  ) {}

  /** Updates visibility from the current scroll offset; returns true when `hidden` changed. */
  onScroll(scrollTop: number, clientHeight = 0, scrollHeight = 0): boolean {
    const maxScroll =
      scrollHeight > 0 && clientHeight > 0
        ? Math.max(0, scrollHeight - clientHeight)
        : Number.POSITIVE_INFINITY;
    const clampedTop = Math.max(0, Math.min(scrollTop, maxScroll));

    if (clampedTop <= 16) {
      this.lastScrollTop = clampedTop;
      if (this.hidden) {
        this.hidden = false;
        return true;
      }
      return false;
    }

    const delta = clampedTop - this.lastScrollTop;
    let changed = false;

    if (delta <= -this.showDelta) {
      if (this.hidden) {
        this.hidden = false;
        changed = true;
      }
      this.lastScrollTop = clampedTop;
    } else if (delta >= this.hideDelta && clampedTop > this.hideThreshold) {
      if (!this.hidden) {
        this.hidden = true;
        changed = true;
      }
      this.lastScrollTop = clampedTop;
    } else if ((this.hidden && delta > 0) || (!this.hidden && delta < 0)) {
      // Keep the turnaround anchor tight so reversing direction responds immediately.
      this.lastScrollTop = clampedTop;
    }

    return changed;
  }

  /** Convenience handler for element `(scroll)` events (ignores non-scrollable targets). */
  onElementScroll(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return this.onScroll(target.scrollTop, target.clientHeight, target.scrollHeight);
  }

  /** Convenience handler for `window:scroll` events. */
  onWindowScroll(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    const doc = document.documentElement;
    return this.onScroll(
      window.scrollY || doc.scrollTop || 0,
      window.innerHeight || doc.clientHeight || 0,
      doc.scrollHeight || 0,
    );
  }

  reset(): void {
    this.hidden = false;
    this.lastScrollTop = 0;
  }
}

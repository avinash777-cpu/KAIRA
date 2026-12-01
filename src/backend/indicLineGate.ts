/**
 * Releases a streamed Hindi/Telugu reply one sentence or line at a time instead
 * of waiting for the whole answer. The script check decides only on the opening
 * piece; once that passes, nothing is withheld, so a reply is never cut short.
 */

const BOUNDARY = /\n\s*|[.!?\u0964]+(?=\s)\s*/u;
const LETTER = /\p{L}/u;

export class IndicLineGate {
  private buffer = '';
  /** Pieces without letters (list numbers) wait for the text that follows. */
  private held = '';
  /** True when the opening piece failed, so the whole reply can be retried. */
  rejected = false;
  accepted = 0;
  /** Later pieces that failed the script check but were still released. */
  mismatched = 0;

  constructor(
    private readonly isValid: (text: string) => boolean,
    private readonly release: (text: string) => void,
  ) {}

  push(delta: string): void {
    this.buffer += delta;
    for (;;) {
      const match = BOUNDARY.exec(this.buffer);
      if (!match) return;
      const end = match.index + match[0].length;
      const piece = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end);
      this.check(piece);
    }
  }

  flush(): void {
    const rest = this.buffer;
    this.buffer = '';
    if (rest) this.check(rest);
    if (this.held && this.accepted > 0) this.release(this.held);
    this.held = '';
  }

  private check(piece: string): void {
    if (this.rejected) return;
    const candidate = this.held + piece;
    if (!LETTER.test(candidate)) {
      this.held = candidate;
      return;
    }
    this.held = '';
    const valid = this.isValid(candidate);
    if (!valid && this.accepted === 0) {
      this.rejected = true;
      return;
    }
    if (!valid) this.mismatched += 1;
    this.accepted += 1;
    this.release(candidate);
  }
}

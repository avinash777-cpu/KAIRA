/**
 * Recent conversation, held in backend memory only: it is never written to disk
 * and is gone when the app restarts or after a long quiet period.
 */

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

export const MEMORY_MAX_TURNS = 8;
export const MEMORY_MAX_CHARS = 8000;
export const MEMORY_MAX_MESSAGE_CHARS = 2000;
export const MEMORY_IDLE_MS = 30 * 60 * 1000;

interface Turn {
  user: string;
  assistant: string;
}

export class ConversationMemory {
  private turns: Turn[] = [];
  private updatedAt = 0;

  constructor(private readonly now: () => number = () => Date.now()) {}

  /** Earlier turns, oldest first, ready to send ahead of the new message. */
  history(): ConversationMessage[] {
    this.expire();
    return this.turns.flatMap((turn): ConversationMessage[] => [
      { role: 'user', content: turn.user },
      { role: 'assistant', content: turn.assistant },
    ]);
  }

  add(user: string, assistant: string): void {
    const turn = { user: clip(user), assistant: clip(assistant) };
    if (!turn.user || !turn.assistant) return;
    this.expire();
    this.turns.push(turn);
    while (
      this.turns.length > MEMORY_MAX_TURNS
      || (this.turns.length > 1 && this.size() > MEMORY_MAX_CHARS)
    ) {
      this.turns.shift();
    }
    this.updatedAt = this.now();
  }

  private expire(): void {
    if (this.turns.length > 0 && this.now() - this.updatedAt > MEMORY_IDLE_MS) this.turns = [];
  }

  private size(): number {
    return this.turns.reduce((sum, turn) => sum + turn.user.length + turn.assistant.length, 0);
  }
}

function clip(text: string): string {
  return text.trim().slice(0, MEMORY_MAX_MESSAGE_CHARS);
}

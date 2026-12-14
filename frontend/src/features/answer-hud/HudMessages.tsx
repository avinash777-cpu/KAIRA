import { useEffect, useRef, useState } from 'react';
import type { TouchEvent, WheelEvent } from 'react';
import type { ConversationMessage } from '../../core/CoreStateController';
import { HUD_HIGHLIGHT_SPOKEN_LINE, MAX_MESSAGES } from './hudConstants';
import { prepareDisplayText } from '../voice/text-prep/tts/textPrep';
import { polishLatinDisplay, transliterateToLatin } from '../voice/reply/transliterate';
import { useTts } from '../voice/tts';

interface HudMessagesProps {
  ctrlPhase: string;
  messages: readonly ConversationMessage[];
  responseDisplayText?: string;
  responseNativeText?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getDisplayText(
  message: ConversationMessage,
  responseDisplayText?: string,
  responseNativeText?: string,
): string {
  if (message.role === 'user') {
    return polishLatinDisplay(transliterateToLatin(message.text), message.text.includes('?'));
  }
  // For the current streaming assistant message (incomplete), use responseDisplayText
  if (!message.complete && responseDisplayText) {
    return polishLatinDisplay(responseDisplayText, responseNativeText?.includes('?') ?? false);
  }
  // For completed assistant messages, parse the display text
  return polishLatinDisplay(prepareDisplayText(message.text), message.text.includes('?'));
}

function scrollTo(el: HTMLDivElement, top: number): void {
  if (typeof el.scrollTo === 'function') {
    el.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  } else {
    el.scrollTop = top;
  }
}

export function HudMessages({
  ctrlPhase,
  messages,
  responseDisplayText,
  responseNativeText,
}: HudMessagesProps) {
  const tts = useTts();
  const scrollRef = useRef<HTMLDivElement>(null);
  const assistantTextRef = useRef<HTMLParagraphElement | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [following, setFollowing] = useState(true);
  const touchStartRef = useRef(0);
  const lastMessageIdRef = useRef<number | null>(null);

  const list = messages.slice(-MAX_MESSAGES);
  const lastMessage = list[list.length - 1];
  const latestUserId = [...list].reverse().find((message) => message.role === 'user')?.id;
  const currentFromId = latestUserId ?? lastMessage?.id;
  const latestText = lastMessage?.text ?? '';
  const lastAssistant = [...list].reverse().find((message) => message.role === 'assistant');
  const lastAssistantId = lastAssistant?.id;
  const spokenLine = tts.state === 'idle' || tts.muted ? null : tts.spokenLine;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const isNewMessage = lastMessage?.id !== lastMessageIdRef.current;
    if (isNewMessage) setFollowing(true);
    lastMessageIdRef.current = lastMessage?.id ?? null;
    if (!isNewMessage && !following) return;
    // While a line is being spoken, the spoken-line effect owns the scroll.
    if (spokenLine !== null) return;
    scrollTo(el, el.scrollHeight);
  }, [list.length, lastMessage?.id, latestText, responseDisplayText, spokenLine, following]);

  useEffect(() => {
    const el = scrollRef.current;
    const messageEl = assistantTextRef.current;
    if (!el || !messageEl || spokenLine === null || !following) return;

    const lines = Array.from(messageEl.querySelectorAll<HTMLElement>('.hud__line'));
    let rect: DOMRect | null = null;
    let height = 0;

    if (lines.length > 0) {
      const line = lines[spokenLine];
      if (!line) return;
      rect = line.getBoundingClientRect();
      height = rect.height;
    } else {
      const node = messageEl.firstChild;
      if (!node || node.nodeType !== 3) return;
      const text = node.nodeValue ?? '';
      if (!text) return;
      const parts = text.split('\n');
      if (spokenLine < 0 || spokenLine >= parts.length) return;
      let start = 0;
      for (let i = 0; i < spokenLine; i += 1) start += parts[i].length + 1;
      const length = parts[spokenLine].length;
      if (length === 0) return;
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + length);
      rect = range.getBoundingClientRect();
      height = rect.height;
    }

    if (!rect || height <= 0) return;
    const box = el.getBoundingClientRect();
    const top = rect.top - box.top + el.scrollTop;
    const bottom = top + height;
    const viewTop = el.scrollTop;
    const viewHeight = el.clientHeight;
    const viewBottom = viewTop + viewHeight;
    const pad = 8;
    if (top >= viewTop + pad && bottom <= viewBottom - pad) return;

    const target = Math.max(
      0,
      Math.min(
        el.scrollHeight - viewHeight,
        bottom - viewHeight + Math.max(16, viewHeight * 0.12),
      ),
    );
    scrollTo(el, target);
  }, [spokenLine, latestText, responseDisplayText, list.length, following]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setScrolled(el.scrollTop > 2);
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 8) {
      setFollowing(true);
    }
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (event.deltaY < 0) setFollowing(false);
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartRef.current = event.touches[0]?.clientY ?? 0;
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    const y = event.touches[0]?.clientY ?? 0;
    if (y > touchStartRef.current + 4) setFollowing(false);
  };

  return (
    <div
      ref={scrollRef}
      className="hud__log"
      data-scrolled={scrolled ? 'true' : undefined}
      data-testid="hud-messages"
      tabIndex={0}
      aria-label="Recent conversation"
      onScroll={handleScroll}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
    >
      {ctrlPhase === 'processing' && (
        <div className="hud__processing" role="status">PROCESSING</div>
      )}
      {list.map((message) => {
        const current = currentFromId !== undefined && message.id >= currentFromId;
        const newest = message.id === lastMessage?.id;
        const displayText = getDisplayText(message, responseDisplayText, responseNativeText);
        const isSpokenMessage = message.role === 'assistant' && message.id === lastAssistantId;
        return (
          <div
            key={message.id}
            className={`hud__message hud__message--${message.role}${current ? ' hud__message--current' : ''}`}
            data-role={message.role}
            data-current={current ? 'true' : undefined}
            aria-live={newest && message.complete ? 'polite' : undefined}
            aria-atomic={newest && message.complete ? 'true' : undefined}
          >
            <span className="hud__label">{message.role === 'user' ? 'YOU' : 'KAIRA'}</span>
            {HUD_HIGHLIGHT_SPOKEN_LINE && isSpokenMessage ? (
              <p className="hud__text" ref={assistantTextRef}>
                {displayText.split('\n').map((line, index) => (
                  <span
                    key={index}
                    className={
                      index === spokenLine ? 'hud__line hud__line--spoken' : 'hud__line'
                    }
                  >
                    {line}
                  </span>
                ))}
              </p>
            ) : (
              <p className="hud__text" ref={isSpokenMessage ? assistantTextRef : undefined}>
                {displayText}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default HudMessages;

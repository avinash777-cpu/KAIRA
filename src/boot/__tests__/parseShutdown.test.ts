import { describe, expect, it } from 'vitest';
import { parseShutdown } from '../parseShutdown';

describe('parseShutdown', () => {
  it.each(['Kaira shut down', 'kaira, shutdown.', 'shut down Kaira', 'please power off', 'kaira band ho jao', 'Kaira shutdown cheyyi', 'షట్ డౌన్ చెయ్యి', 'बंद हो जाओ', 'Kira, shut-down', 'Shut down.', 'शटडाउन।', 'Kiara, shut town', 'Kaira, can you shut down', 'షట్\u200cడౌన్'])(
    'accepts %s',
    (text) => expect(parseShutdown(text)).toBe(true),
  );

  it.each(['shut down spotify', 'how do I shut down my laptop', 'open spotify', 'what is a shutdown', 'turn off the lights'])(
    'ignores %s',
    (text) => expect(parseShutdown(text)).toBe(false),
  );
});

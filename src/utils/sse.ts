/**
 * Minimal parser for a `text/event-stream` body read through `fetch`.
 *
 * `EventSource` cannot POST or send an Authorization header, so the chat stream
 * is read as raw text and split into events here, following the SSE rules:
 * lines are `field: value`, `data` lines of one event are joined with `\n`,
 * a blank line dispatches the event, and lines starting with `:` are comments.
 */

export interface SseMessage {
  event: string;
  data: string;
  id: string | null;
}

export interface SseParser {
  /** Feed the next decoded chunk; complete events are dispatched synchronously. */
  feed: (chunk: string) => void;
  /** Dispatch a last event that was not followed by a blank line. */
  flush: () => void;
}

export const createSseParser = (onMessage: (message: SseMessage) => void): SseParser => {
  let buffer = '';
  let event = '';
  let data: string[] = [];
  let id: string | null = null;

  const dispatch = () => {
    if (data.length > 0) {
      onMessage({ event: event || 'message', data: data.join('\n'), id });
    }
    event = '';
    data = [];
  };

  const processLine = (line: string) => {
    if (line === '') {
      dispatch();
      return;
    }
    if (line.startsWith(':')) return;

    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
    else if (field === 'id') id = value;
  };

  return {
    feed: (chunk) => {
      buffer += chunk;
      let newline = buffer.search(/\r\n|\r|\n/);
      while (newline !== -1) {
        const line = buffer.slice(0, newline);
        const width = buffer.startsWith('\r\n', newline) ? 2 : 1;
        // A lone '\r' at the end may be the first half of '\r\n': wait for more.
        if (buffer[newline] === '\r' && newline === buffer.length - 1) break;
        buffer = buffer.slice(newline + width);
        processLine(line);
        newline = buffer.search(/\r\n|\r|\n/);
      }
    },
    flush: () => {
      if (buffer !== '') {
        processLine(buffer);
        buffer = '';
      }
      dispatch();
    },
  };
};

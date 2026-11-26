import type { IncomingMessage, ServerResponse, Server } from 'node:http';

type Options = {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  /** Logger satu baris per request upstream (default console.log). */
  log?: (line: string) => void;
  /** Sumber waktu (ms), untuk pengujian cache. */
  now?: () => number;
};
export function createTrafficHandler(options?: Options): (req: IncomingMessage, res: ServerResponse) => Promise<void>;
export function createTrafficServer(options?: Options): Server;

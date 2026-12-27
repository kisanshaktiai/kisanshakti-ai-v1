// Captures the request handler that index.ts registers, instead of opening a port.
export function serve(h: (r: Request) => Promise<Response>) { (globalThis as any).__chatHandler = h; }

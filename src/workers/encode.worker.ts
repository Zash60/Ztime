// Encode worker — thin adapter over the testable session in encode-session.ts.
// The muxer is imported STATICALLY so the Vite worker bundle resolves the
// vendored mediabunny itself: no muxerUrl in the init message and no
// document.baseURI fragility (the old js/generator.js workaround).
import { createEncodeSession, type InMessage, type OutMessage } from './encode-session'
import type { MuxerModule } from '../lib/muxer'

// DOM lib types `self` as Window; in a module worker it is the worker scope.
type WorkerScope = {
  onmessage: ((event: MessageEvent) => void) | null
  postMessage(message: OutMessage, transfer?: Transferable[]): void
}
const scope = self as unknown as WorkerScope

const session = createEncodeSession({
  importMuxer: () => import('../vendor/mediabunny.min.mjs').then((m) => m as unknown as MuxerModule),
  post: (msg) => {
    // Transfer the MP4 buffer back to the main thread without a copy.
    if (msg.type === 'done' && msg.buffer) scope.postMessage(msg, [msg.buffer])
    else scope.postMessage(msg)
  },
})

scope.onmessage = (event: MessageEvent) => {
  const msg = event.data as InMessage | undefined
  if (!msg) return
  if (msg.type === 'init') void session.init(msg)
  else if (msg.type === 'frame') void session.frame(msg)
  else if (msg.type === 'cancel') void session.cancel()
}

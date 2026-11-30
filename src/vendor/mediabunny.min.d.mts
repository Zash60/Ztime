// Type view of the vendored mediabunny ESM bundle. The real module is the
// minified .mjs next to this file; the session only consumes MuxerModule and
// validateMuxer() guards the required exports at runtime.
import type { MuxerModule } from '../lib/muxer'

declare const mediabunny: MuxerModule
export = mediabunny

// DEV-ONLY glue harness: renders the M3 component layer so the browser can
// prove the glue recipes that happy-dom cannot exercise (slot assignment
// inside md-select). Not part of the production bundle — mounted by main.tsx
// only under `import.meta.env.DEV` with ?harness in the URL.
import { useState } from 'react'
import { TextField, Select, Switch, Button, ProgressBar } from './index'

export function Harness() {
  const [text, setText] = useState('01:00.000')
  const [format, setFormat] = useState('mmm')
  const [on, setOn] = useState(false)
  const [pct, setPct] = useState(40)
  return (
    <main className="rig-main" style={{ display: 'grid', gap: 24, maxWidth: 720 }}>
      <h1 className="rig-brand">harness</h1>
      <TextField label="Final time" value={text} onValue={setText} />
      <p className="rig-tag" id="text-out">typed: {text}</p>
      <Select
        label="Time format"
        value={format}
        onValue={setFormat}
        options={[
          { value: 'mmm', label: 'M:SS.mmm' },
          { value: 'cc', label: 'M:SS.cc' },
          { value: 'd', label: 'M:SS.d' },
        ]}
      />
      <p className="rig-tag" id="format-out">chosen: {format}</p>
      <Switch checked={on} onChange={setOn} label="Stream to disk" supportingText="MP4 direto para o arquivo" />
      <p className="rig-tag" id="switch-out">switch: {String(on)}</p>
      <Button onClick={() => setPct((p) => (p >= 100 ? 0 : p + 20))}>advance</Button>
      <ProgressBar value={pct} />
      <p className="rig-tag" id="pct-out">progress: {pct}</p>
    </main>
  )
}
'use client';
// TEMP: drag-and-drop check. Delete before commit.
import { useState } from 'react';
import { ImagePicker } from '@/components/movies/ImagePicker';

export default function DropCheck() {
  const [log, setLog] = useState<string[]>([]);
  const add = (m: string) => setLog((l) => [...l, m]);
  return (
    <main className="min-h-dvh bg-canvas p-10">
      <div className="w-72">
        <ImagePicker
          label="Постер"
          url={null}
          aspect="aspect-[2/3]"
          onUploaded={(u) => add(`uploaded ${u}`)}
          onError={(m) => add(`error: ${m}`)}
          onBusy={(b) => add(`busy ${b}`)}
        />
      </div>
      <pre id="log" className="mt-4 text-xs text-ink">{log.join('\n')}</pre>
    </main>
  );
}

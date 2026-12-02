'use client';

import { useId, useRef, useState } from 'react';
import { IconClose, IconSpinner, IconUpload } from '@/components/icons';
import { CallError, imageProblem, messageOf, uploadImage } from '@/lib/client-api';
import { prepareImage, TooLargeError } from '@/lib/image-resize';

/**
 * Click-to-pick or drop-a-file image slot (one tab stop: the button; the file input is only opened
 * by it). Shows
 * the local file straight away, uploads in the background and hands the stored URL, and the raw
 * file for tone sampling, to the parent. `onBusy` lets the parent hold Save while a file is going up.
 */
export function ImagePicker({
  label,
  url,
  aspect,
  alpha = false,
  onUploaded,
  onError,
  onBusy,
  onRemove,
}: {
  label: string;
  url: string | null;
  aspect: string;
  /** A transparent title logo: PNG or WebP only, kept transparent, shown whole instead of cropped. */
  alpha?: boolean;
  onUploaded: (url: string, file: File) => void;
  onError: (message: string) => void;
  onBusy: (busy: boolean) => void;
  /** Shows a small remove button over the picture while one is set. */
  onRemove?: () => void;
}) {
  const labelId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [local, setLocal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const shown = local ?? url;

  async function pick(file: File | undefined) {
    if (!file) return;
    const problem =
      imageProblem(file) ??
      (alpha && file.type === 'image/jpeg'
        ? 'Лого тунгалаг дэвсгэртэй PNG эсвэл WebP байх ёстой.'
        : null);
    if (problem) {
      onError(problem);
      if (input.current) input.current.value = '';
      return;
    }
    const preview = URL.createObjectURL(file);
    setLocal((old) => {
      if (old) URL.revokeObjectURL(old);
      return preview;
    });
    setBusy(true);
    onBusy(true);
    try {
      const ready = await prepareImage(file, { alpha });
      onUploaded(await uploadImage(ready), ready);
    } catch (err) {
      onError(
        err instanceof TooLargeError
          ? messageOf(new CallError(413, 'file_too_large'))
          : err instanceof CallError
            ? messageOf(err)
            : messageOf(new CallError(0, 'image_unreadable')),
      );
      setLocal(null);
    } finally {
      setBusy(false);
      onBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div>
      <span id={labelId} className="mb-1.5 block text-[13px] font-medium text-body">
        {label}
      </span>
      <div className="relative">
        <button
          type="button"
          aria-labelledby={labelId}
          aria-busy={busy}
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            if (busy || !e.dataTransfer.types.includes('Files')) return;
            // Without this the browser would open the dropped file instead of handing it to us.
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            setOver(true);
          }}
          onDragLeave={(e) => {
            // Moving over the preview inside still counts as over the slot.
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            if (!busy) pick(e.dataTransfer.files[0]);
          }}
          className={`focus-ring group relative block w-full overflow-hidden rounded-card border border-dashed bg-canvas transition-colors ${over ? 'border-action bg-action/5' : 'border-ink/15 hover:border-ink/30'} ${aspect} ${alpha ? 'dark' : ''}`}
        >
          {shown ? (
            // biome-ignore lint/performance/noImgElement: local preview of a just-picked file
            <img
              src={shown}
              alt=""
              className={`absolute inset-0 size-full ${alpha ? 'object-contain p-4' : 'object-cover'}`}
            />
          ) : (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-muted">
              <IconUpload size={22} />
              <span className="text-[13px]">Зураг сонгох эсвэл чирч оруулах</span>
            </span>
          )}
          {over && (
            <span className="absolute inset-0 flex items-center justify-center bg-action/15 text-[13px] font-medium text-action">
              Энд буулгана уу
            </span>
          )}
          {shown && !over && (
            <span className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-1.5 text-left text-[12px] text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              Солих
            </span>
          )}
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/55">
              <IconSpinner
                size={22}
                className="animate-spin text-white"
                aria-label="Байршуулж байна"
              />
            </span>
          )}
        </button>
        {onRemove && shown && !busy && (
          <button
            type="button"
            aria-label="Зургийг хасах"
            onClick={() => {
              setLocal((old) => {
                if (old) URL.revokeObjectURL(old);
                return null;
              });
              onRemove();
            }}
            className="focus-ring absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/75"
          >
            <IconClose size={14} aria-hidden />
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={alpha ? 'image/png,image/webp' : 'image/jpeg,image/png,image/webp'}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => pick(e.target.files?.[0])}
      />
    </div>
  );
}

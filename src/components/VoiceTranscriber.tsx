import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Keyboard, Copy, Check, StickyNote, Send, Trash2 } from 'lucide-react';
import { useDictation } from '../lib/useDictation';

const WAVE = [6, 14, 9, 22, 12, 28, 16, 10, 24, 8, 18, 30, 12, 20, 9, 26, 14, 7, 19, 11, 25, 9];

interface Props {
  onSaveNote: (text: string) => void;
  onSendToAssistant?: (text: string) => void;
}

/**
 * Transcripción con lo que ya trae el celular:
 * 1) el reconocimiento de voz del navegador (Safari en iOS, Chrome en Android), o
 * 2) el micrófono del teclado del sistema, que dicta dentro del cuadro de texto.
 */
export function VoiceTranscriber({ onSaveNote, onSendToAssistant }: Props) {
  const { supported, listening, text, interim, error, toggle, stop, setText, reset } = useDictation();
  const [open, setOpen] = useState(false);
  const [keyboardMode, setKeyboardMode] = useState(false);
  const [copied, setCopied] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const showKeyboardHint = keyboardMode || !supported || !!error;
  const value = interim ? `${text}${text ? ' ' : ''}${interim}` : text;

  useEffect(() => {
    if (open && showKeyboardHint) areaRef.current?.focus();
  }, [open, showKeyboardHint]);

  function handleMic() {
    setOpen(true);
    if (!supported) {
      setKeyboardMode(true);
      areaRef.current?.focus();
      return;
    }
    setKeyboardMode(false);
    toggle();
  }

  function useKeyboard() {
    stop();
    setOpen(true);
    setKeyboardMode(true);
    // El foco debe darse dentro del gesto del usuario para que iOS abra el teclado.
    areaRef.current?.focus();
  }

  async function copy() {
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function finish(action: (t: string) => void) {
    stop();
    const t = text.trim();
    if (!t) return;
    action(t);
    reset();
    setOpen(false);
  }

  return (
    <div className="mt-6">
      <div className="flex items-center justify-center gap-[3px]">
        {WAVE.slice(0, 11).map((h, i) => (
          <span
            key={i}
            className={`w-[3px] rounded-full bg-apricot origin-center ${listening ? 'voice-bar' : ''}`}
            style={{ height: h, animationDelay: `${(i % 6) * 90}ms` }}
          />
        ))}
        <button
          type="button"
          onClick={handleMic}
          className={`mx-2 w-12 h-12 rounded-full text-white flex items-center justify-center shadow-float hover:scale-105 active:scale-95 transition ${
            listening ? 'bg-red-500 voice-pulse' : 'bg-ink'
          }`}
          aria-label={listening ? 'Detener transcripción' : 'Transcribir por voz'}
          aria-pressed={listening}
        >
          {listening ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
        </button>
        {WAVE.slice(11).map((h, i) => (
          <span
            key={i}
            className={`w-[3px] rounded-full bg-apricot origin-center ${listening ? 'voice-bar' : ''}`}
            style={{ height: h, animationDelay: `${((i + 3) % 6) * 90}ms` }}
          />
        ))}
      </div>

      {!open && (
        <p className="text-center text-xs text-slate-400 mt-3">Toca el micrófono para transcribir lo que dices</p>
      )}

      {/* Se monta siempre (oculto) para poder darle foco en el mismo toque y abrir el teclado en iOS. */}
      <div className={open ? 'mt-4 space-y-2 fade-up' : 'h-0 overflow-hidden'}>
        <p className="text-xs text-slate-500 text-center" aria-live="polite">
          {listening
            ? 'Escuchando… habla con normalidad. Toca el cuadro rojo para terminar.'
            : error
              ? error
              : showKeyboardHint
                ? 'Toca el micrófono 🎙 de tu teclado y dicta. El texto aparecerá aquí.'
                : text
                  ? 'Puedes corregir el texto antes de guardarlo.'
                  : 'Toca el micrófono para empezar.'}
        </p>
        <textarea
          ref={areaRef}
          value={value}
          onChange={(e) => setText(e.target.value)}
          readOnly={listening}
          rows={4}
          placeholder="La transcripción aparecerá aquí…"
          className="field resize-none text-sm leading-relaxed"
          aria-label="Texto transcrito"
          tabIndex={open ? 0 : -1}
        />
        {open && (
          <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => finish(onSaveNote)} disabled={!text.trim()} className="chip disabled:opacity-40">
              <StickyNote className="w-3.5 h-3.5" /> Nota
            </button>
            {onSendToAssistant && (
              <button type="button" onClick={() => finish(onSendToAssistant)} disabled={!text.trim()} className="chip disabled:opacity-40">
                <Send className="w-3.5 h-3.5" /> Asistente
              </button>
            )}
            <button type="button" onClick={copy} disabled={!text.trim()} className="chip disabled:opacity-40" aria-label="Copiar texto" title="Copiar">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={reset} disabled={!value} className="chip disabled:opacity-40" aria-label="Borrar texto" title="Borrar">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          {supported && !keyboardMode && (
            <button type="button" onClick={useKeyboard} className="mx-auto text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1">
              <Keyboard className="w-3.5 h-3.5" /> Prefiero dictar con el teclado
            </button>
          )}
          </>
        )}
      </div>
    </div>
  );
}

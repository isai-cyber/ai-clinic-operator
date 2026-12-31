import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Dictado con el reconocimiento de voz que trae el propio navegador (Web Speech API).
 * No usa servicios ni claves propias: en iPhone/iPad lo resuelve Safari con el dictado de iOS
 * y en Android lo resuelve Chrome con el reconocimiento de voz del sistema.
 * Si el navegador no lo trae, `supported` es false y la interfaz debe ofrecer el
 * micrófono del teclado del celular (dictado del teclado), que funciona en cualquier campo de texto.
 */

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type RecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => RecognitionLike;

function getCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Permite el acceso al micrófono en los ajustes del navegador para dictar.',
  'service-not-allowed': 'El dictado está desactivado en este dispositivo. Usa el micrófono del teclado.',
  'audio-capture': 'No se encontró un micrófono disponible.',
  network: 'El dictado del navegador no está disponible sin conexión. Usa el micrófono del teclado.',
  'language-not-supported': 'Tu dispositivo no tiene el dictado en español activado.',
};

function joinText(a: string, b: string) {
  if (!a) return b.trim();
  if (!b.trim()) return a;
  return `${a.replace(/\s+$/, '')} ${b.trim()}`;
}

export function useDictation(lang = 'es-MX') {
  const [supported] = useState(() => getCtor() !== null);
  const [listening, setListening] = useState(false);
  const [text, setTextState] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<RecognitionLike | null>(null);
  const baseRef = useRef('');
  const wantRef = useRef(false);

  const setText = useCallback((value: string) => {
    baseRef.current = value;
    setTextState(value);
  }, []);

  const begin = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let finals = '';
      let pending = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finals += r[0].transcript;
        else pending += r[0].transcript;
      }
      if (finals) {
        baseRef.current = joinText(baseRef.current, finals);
        setTextState(baseRef.current);
      }
      setInterim(pending.trim());
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      wantRef.current = false;
      setError(ERRORS[e.error] || 'No se pudo usar el dictado. Usa el micrófono del teclado.');
    };
    rec.onend = () => {
      setInterim('');
      // Algunos navegadores cortan tras un silencio: si el usuario no lo detuvo, seguimos escuchando.
      if (wantRef.current) {
        try {
          rec.start();
          return;
        } catch {
          wantRef.current = false;
        }
      }
      recRef.current = null;
      setListening(false);
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      wantRef.current = false;
      setError('No se pudo iniciar el dictado.');
    }
  }, [lang]);

  const start = useCallback(() => {
    if (recRef.current) return;
    setError(null);
    wantRef.current = true;
    begin();
  }, [begin]);

  const stop = useCallback(() => {
    wantRef.current = false;
    recRef.current?.stop();
  }, []);

  const reset = useCallback(() => {
    setText('');
    setInterim('');
    setError(null);
  }, [setText]);

  useEffect(
    () => () => {
      wantRef.current = false;
      recRef.current?.abort();
    },
    []
  );

  return { supported, listening, text, interim, error, start, stop, toggle: listening ? stop : start, setText, reset };
}

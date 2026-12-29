import { useEffect, useRef, useState } from 'react';
import { SANDBOX } from '../lib/env';
import { transcribe } from '../lib/record';

interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
}
type Ctor = new () => Recognition;

const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
const Engine = SANDBOX ? undefined : w.SpeechRecognition ?? w.webkitSpeechRecognition;

const canRecord = !SANDBOX && typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
const MAX_SECONDS = 120;
const QUIETEST = 0.004; // below this is silence on any microphone
const PAUSE_MS = 700; // silence that ends a phrase
const LONGEST_MS = 6000; // cut here even without a pause, so text keeps coming

/**
 * With `viaServer`, records and lets Gemini write the text phrase by phrase, at each pause.
 * Otherwise uses the browser's own speech service.
 */
export function useSpeech(onText: (t: string) => void, onError: (m: string) => void, viaServer: boolean) {
  const [listening, setListening] = useState(false);
  const ref = useRef<Recognition | null>(null);
  useEffect(() => () => ref.current?.stop(), []);
  const [working, setWorking] = useState(false);
  const stopRecording = useRef<(() => void) | null>(null);
  const opening = useRef(false);
  const alive = useRef(true);
  const send = useRef(onText);
  send.current = onText;
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; stopRecording.current?.(); };
  }, []);

  async function record() {
    if (stopRecording.current) { stopRecording.current(); return; }
    if (opening.current || working) return;
    opening.current = true;
    let stream: MediaStream;
    try {
      // The browser asks "allow the microphone?" here, the first time.
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError('The microphone is blocked. Allow it from the icon next to the address bar.');
      opening.current = false;
      return;
    }
    const context = new AudioContext();
    const meter = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(meter);
    const wave = new Float32Array(meter.fftSize);

    let queue = Promise.resolve(); // keeps the phrases in the order they were said
    let sent = 0;
    let spoke = false;
    let peak = 0; // loudest recent volume, so a soft voice still counts
    let quietSince = 0;
    let began = Date.now();
    let recorder: MediaRecorder;

    const startPhrase = () => {
      const r = new MediaRecorder(stream);
      const parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        const last = !stopRecording.current;
        // Silence is not sent. A very quiet microphone still gets its one recording through.
        if (alive.current && (spoke || (last && !sent))) {
          sent++;
          const audio = new Blob(parts, { type: r.mimeType });
          queue = queue.then(async () => {
            try {
              const text = await transcribe(audio);
              if (text && alive.current) send.current(text);
            } catch (e) {
              onError(e instanceof Error ? e.message : 'Voice input failed.');
            }
          });
        }
        spoke = false;
        quietSince = 0;
        began = Date.now();
        if (!last) { startPhrase(); return; }
        stream.getTracks().forEach((t) => t.stop());
        void context.close();
        setListening(false);
        setWorking(true);
        void queue.then(() => setWorking(false));
      };
      recorder = r;
      r.start();
    };

    const watch = window.setInterval(() => {
      meter.getFloatTimeDomainData(wave);
      const volume = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
      const now = Date.now();
      peak = Math.max(volume, peak * 0.99);
      document.documentElement.style.setProperty('--voice', Math.min(volume * 4, 0.35).toFixed(3));
      if (volume > Math.max(QUIETEST, peak * 0.2)) { spoke = true; quietSince = 0; } else quietSince ||= now;
      const paused = spoke && quietSince && now - quietSince > PAUSE_MS && now - began > 1500;
      if (recorder.state === 'recording' && (paused || (spoke && now - began > LONGEST_MS))) recorder.stop();
    }, 100);
    const limit = window.setTimeout(() => stopRecording.current?.(), MAX_SECONDS * 1000);
    stopRecording.current = () => {
      stopRecording.current = null;
      clearInterval(watch);
      clearTimeout(limit);
      document.documentElement.style.removeProperty('--voice');
      if (recorder.state === 'recording') recorder.stop();
    };
    startPhrase();
    setListening(true);
    opening.current = false;
  }

  function toggle() {
    if (viaServer) { void record(); return; }
    if (listening) { ref.current?.stop(); return; }
    if (!Engine) return;
    const r = new Engine();
    r.lang = navigator.language;
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) onText(e.results[i][0].transcript.trim());
    };
    r.onerror = (e) => onError(e.error === 'not-allowed' ? 'Microphone access was blocked.' : `Voice input failed (${e.error}).`);
    r.onend = () => setListening(false);
    ref.current = r;
    r.start();
    setListening(true);
  }
  return { supported: viaServer ? canRecord : Boolean(Engine), listening, working, toggle };
}

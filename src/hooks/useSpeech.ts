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

/** The language the live words follow. Gemini's final text understands any language by itself. */
const LIVE_LANG = 'ar-MA';

/**
 * Shows the words while they are being said, using the browser's own speech service.
 * Only a preview: where the browser has none (or it cannot share the microphone) nothing shows.
 */
function livePreview(lang: string, onWords: (t: string) => void) {
  if (!Engine) return null;
  let on = true, said = '', now = '', skip = 0, count = 0;
  let r: Recognition;
  const begin = () => {
    r = new Engine();
    r.lang = lang; r.interimResults = true; r.continuous = true;
    r.onresult = (e) => {
      count = e.results.length;
      now = Array.from({ length: count - skip }, (_, i) => e.results[skip + i][0].transcript).join(' ').trim();
      onWords(`${said} ${now}`.trim());
    };
    r.onerror = (e) => { if (e.error !== 'no-speech') on = false; };
    // The browser stops by itself after a silence: start it again while still recording.
    r.onend = () => { said = `${said} ${now}`.trim(); now = ''; skip = 0; count = 0; if (on) begin(); };
    try { r.start(); } catch { on = false; }
  };
  begin();
  return {
    /** Hands over the words of the phrase that just ended. */
    cut() { const t = `${said} ${now}`.trim(); said = ''; now = ''; skip = count; return t; },
    stop() { on = false; try { r.stop(); } catch { /* already stopped */ } },
  };
}

/**
 * With `viaServer`, records and lets Gemini write the text phrase by phrase, at each pause.
 * Otherwise uses the browser's own speech service.
 */
export function useSpeech(onText: (t: string) => void, onError: (m: string) => void, viaServer: boolean) {
  const [listening, setListening] = useState(false);
  const ref = useRef<Recognition | null>(null);
  useEffect(() => () => ref.current?.stop(), []);
  const [working, setWorking] = useState(false);
  const [draft, setDraft] = useState('');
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
    // Words shown live: phrases still waiting for Gemini, then the one being said.
    const waiting: string[] = [];
    let current = '';
    const show = () => { if (alive.current) setDraft([...waiting, current].join(' ').trim()); };
    const live = livePreview(LIVE_LANG, (t) => { current = t; show(); });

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
          waiting.push(live?.cut() ?? '');
          current = '';
          queue = queue.then(async () => {
            try {
              const text = await transcribe(audio);
              if (text && alive.current) send.current(text);
            } catch (e) {
              onError(e instanceof Error ? e.message : 'Voice input failed.');
            }
            waiting.shift();
            show();
          });
        }
        spoke = false;
        quietSince = 0;
        began = Date.now();
        if (!last) { startPhrase(); return; }
        live?.stop();
        stream.getTracks().forEach((t) => t.stop());
        void context.close();
        setListening(false);
        setWorking(true);
        void queue.then(() => { setWorking(false); setDraft(''); });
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
  return { supported: viaServer ? canRecord : Boolean(Engine), listening, working, toggle, draft };
}

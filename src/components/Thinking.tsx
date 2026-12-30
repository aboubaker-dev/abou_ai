import { useEffect, useState } from 'react';
import { Ring } from './Ring';

const STEPS = ['Thinking', 'Reading your question', 'Shaping the answer', 'Almost there'];

/** elbo ai's waiting mark: the welcome ring, small, with changing words. */
export function Thinking() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 2600);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="thinking" role="status">
      <Ring />
      <span className="shimmer" key={step}>{STEPS[step]}…</span>
    </div>
  );
}

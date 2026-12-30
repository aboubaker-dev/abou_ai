import { lazy, Suspense, type ComponentProps } from 'react';

// The formatting and code-colouring libraries are the heaviest part of the app,
// so they arrive after the first screen. Until then the plain text is shown.
const load = () => import('./Markdown');
const Full = lazy(() => load().then((m) => ({ default: m.Markdown })));
setTimeout(() => void load(), 300);

export function Markdown(props: ComponentProps<typeof Full>) {
  return <Suspense fallback={<p style={{ whiteSpace: 'pre-wrap' }}>{props.text}</p>}><Full {...props} /></Suspense>;
}

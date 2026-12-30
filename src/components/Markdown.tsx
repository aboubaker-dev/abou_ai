import { Children, isValidElement, memo, useRef, useState, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { download } from '../lib/files';
import { copyText } from '../lib/utils';
import { MadePicture } from './MadePicture';

function CodeBlock({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  const code = Children.toArray(children)[0];
  const lang = isValidElement<{ className?: string }>(code) ? /language-(\S+)/.exec(code.props.className ?? '')?.[1] : undefined;
  return (
    <div className="code">
      <div className="code-head">
        <span>{lang ?? 'text'}</span>
        <button onClick={async () => {
          if (await copyText(ref.current?.textContent ?? '')) { setCopied(true); setTimeout(() => setCopied(false), 1500); }
        }}>{copied ? 'Copied ✓' : 'Copy'}</button>
        <button onClick={() => download(`elbo-code.${lang ?? 'txt'}`, ref.current?.textContent ?? '')}>Download</button>
      </div>
      <pre ref={ref} tabIndex={0}>{children}</pre>
    </div>
  );
}

const CALLOUT = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/;

/** Turns GitHub-style "> [!NOTE]" quotes into labelled callouts. */
function remarkCallouts() {
  type Node = { type: string; value?: string; children?: Node[]; data?: { hProperties?: Record<string, string> } };
  const walk = (node: Node) => {
    if (node.type === 'blockquote') {
      const text = node.children?.[0]?.children?.[0];
      const match = text?.value ? CALLOUT.exec(text.value) : null;
      if (match && text?.value !== undefined) {
        text.value = text.value.slice(match[0].length);
        node.data = { hProperties: { 'data-callout': match[1].toLowerCase() } };
      }
    }
    node.children?.forEach(walk);
  };
  return walk;
}

const components: Components = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => <div className="table-wrap" tabIndex={0}><table>{children}</table></div>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  // Remote images in model output can leak data through their URL, so show a link instead.
  // Pictures made by this app's own server are safe to show.
  img: ({ src, alt }) => typeof src === 'string' && /^\/api\/images\/[a-f0-9]+\.jpg$/.test(src)
    ? <MadePicture src={src} alt={alt ?? ''} />
    : <a href={typeof src === 'string' ? src : undefined} target="_blank" rel="noopener noreferrer">{alt || 'image link'}</a>,
};

export const Markdown = memo(({ text }: { text: string }) => (
  <div className="md" dir="auto">
    <ReactMarkdown remarkPlugins={[remarkGfm, remarkCallouts]} rehypePlugins={[rehypeHighlight]} components={components}>{text}</ReactMarkdown>
  </div>
));

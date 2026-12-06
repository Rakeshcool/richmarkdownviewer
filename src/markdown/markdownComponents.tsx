import { CodeBlock } from './components/CodeBlock';
import { Image } from './components/Image';
import { Video } from './components/Video';
import { MermaidBlock } from './components/MermaidBlock';
import { isVideoFile } from '../filesystem/pathUtils';
import { cleanMediaSrc } from '../filesystem/mediaResolver';
import { type Components } from 'react-markdown';
import { useAppStore } from '../state/appState';
import { resolveRelativePath } from '../filesystem/pathUtils';

export const markdownComponents: Components = {
  pre: ({ children }) => {
    return <>{children}</>;
  },
  code: ({ className, children, ...props }) => {
    const match = /language-(\w+)/.exec(className || '');
    const isBlock = String(children).includes('\n');

    if (isBlock) {
      if (match?.[1] === 'mermaid') {
        return <MermaidBlock code={String(children).replace(/\n$/, '')} />;
      }
      return (
        <CodeBlock language={match?.[1]}>
          {String(children).replace(/\n$/, '')}
        </CodeBlock>
      );
    }

    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  },
  img: ({ src, alt, title, width, height }) => {
    if (typeof src === 'string' && isVideoFile(cleanMediaSrc(src))) {
      return <Video src={src} alt={alt} title={title} />;
    }
    return <Image src={src} alt={alt} title={title} width={width} height={height} />;
  },
  video: ({ src }) => {
    return <Video src={typeof src === 'string' ? src : undefined} />;
  },
  table: ({ children }) => {
    return (
      <div style={{ overflowX: 'auto', margin: '0 0 1em 0' }}>
        <table>{children}</table>
      </div>
    );
  },
  a: ({ href, children, ...props }) => {
    const isExternal = href?.startsWith('http://') || href?.startsWith('https://');

    if (isExternal) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
          {children}
        </a>
      );
    }

    // Relative .md link → navigate within the app
    if (href && /\.md($|[?#])/i.test(href)) {
      return <InternalLink href={href} {...props}>{children}</InternalLink>;
    }

    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
  input: ({ checked, ...props }) => {
    return (
      <input
        type="checkbox"
        checked={checked}
        disabled
        readOnly
        style={{ marginRight: '0.5em', accentColor: 'var(--primary)' }}
        {...props}
      />
    );
  },
};

/** Click handler for relative .md links inside documents. */
function InternalLink({ href, children, ...props }: { href?: string; children?: React.ReactNode; [key: string]: unknown }) {
  const openByPath = useAppStore((s) => s.openByPath);
  const activePath = useAppStore((s) => s.tabs.find((t) => t.id === s.activeTabId)?.document.path ?? '');

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!href) return;
    const resolved = resolveRelativePath(activePath, href);
    if (resolved && openByPath(resolved)) return;
    // Fall back: try matching by file name anywhere in the tree
    const fileName = href.split('/').pop() ?? '';
    const store = useAppStore.getState();
    const all = flatten(store.fileTree);
    const hit = all.find((f) => f.name === fileName);
    if (hit) {
      store.openByPath(hit.path);
    } else {
      store.showToast(`Cannot open link: ${href}`);
    }
  };

  return (
    <a href={href} onClick={handleClick} className="internal-link" {...props}>
      {children}
    </a>
  );
}

function flatten(nodes: import('../types').FileNode[]): import('../types').FileNode[] {
  const out: import('../types').FileNode[] = [];
  for (const n of nodes) {
    if (n.type === 'file') out.push(n);
    if (n.children) out.push(...flatten(n.children));
  }
  return out;
}

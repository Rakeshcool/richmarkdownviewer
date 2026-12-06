import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import { remarkPlugins, rehypePlugins } from './markdownPlugins';
import { markdownComponents } from './markdownComponents';
import '../styles/markdown.css';

interface ChatRendererProps {
  content: string;
}

export const ChatRenderer = memo(function ChatRenderer({ content }: ChatRendererProps) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

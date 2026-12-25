import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/*
 * Markdown of an answer. Raw HTML in the text is dropped (skipHtml) and links
 * go through react-markdown's default URL filter, so model output cannot
 * inject markup or javascript: links.
 */
const components: Components = {
  p: ({ node: _node, ...props }) => <p className="my-2 first:mt-0 last:mb-0" {...props} />,
  ul: ({ node: _node, ...props }) => <ul className="my-3 list-disc space-y-2 pl-5 marker:text-slate-400" {...props} />,
  ol: ({ node: _node, ...props }) => <ol className="my-3 list-decimal space-y-2 pl-5 marker:text-slate-400" {...props} />,
  li: ({ node: _node, ...props }) => <li className="pl-1 text-slate-600" {...props} />,
  strong: ({ node: _node, ...props }) => <strong className="font-semibold text-slate-900" {...props} />,
  em: ({ node: _node, ...props }) => <em className="text-slate-500" {...props} />,
  h1: ({ node: _node, ...props }) => <h3 className="mb-2 mt-4 text-base font-semibold text-slate-900" {...props} />,
  h2: ({ node: _node, ...props }) => <h3 className="mb-2 mt-4 text-base font-semibold text-slate-900" {...props} />,
  h3: ({ node: _node, ...props }) => <h4 className="mb-1 mt-3 text-sm font-semibold text-slate-900" {...props} />,
  a: ({ node: _node, ...props }) => (
    <a className="text-blue-700 underline underline-offset-2 hover:text-blue-900" target="_blank" rel="noopener noreferrer" {...props} />
  ),
  code: ({ node: _node, className, ...props }) => (
    <code className={className ?? 'rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[0.85em] text-slate-800'} {...props} />
  ),
  pre: ({ node: _node, ...props }) => (
    <pre className="my-3 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100" {...props} />
  ),
  table: ({ node: _node, ...props }) => (
    <div className="my-3 overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-sm" {...props} />
    </div>
  ),
  th: ({ node: _node, ...props }) => (
    <th className="border-b border-slate-200 px-3 py-2 text-left text-xs font-semibold text-slate-500" {...props} />
  ),
  td: ({ node: _node, ...props }) => <td className="border-b border-slate-100 px-3 py-2 text-slate-700" {...props} />,
};

export const MarkdownText = ({ text }: { text: string }) => (
  <div className="text-[15px] leading-7 text-slate-800">
    <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
      {text}
    </Markdown>
  </div>
);

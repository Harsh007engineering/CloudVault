import Markdown from 'react-markdown';
import Papa from 'papaparse';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import python from 'highlight.js/lib/languages/python';
import cpp from 'highlight.js/lib/languages/cpp';
import java from 'highlight.js/lib/languages/java';
import xml from 'highlight.js/lib/languages/xml';
import sql from 'highlight.js/lib/languages/sql';
import 'highlight.js/styles/github-dark.css';
for (const [key, language] of Object.entries({ javascript, python, cpp, java, xml, sql }))
  hljs.registerLanguage(key, language);
export default function TextViewer({ ext, text }) {
  if (text.length > 64000) return <pre>{text}</pre>;
  if (ext === 'md')
    return (
      <div className="cv-markdown">
        <Markdown skipHtml disallowedElements={['img', 'a']} unwrapDisallowed>
          {text}
        </Markdown>
      </div>
    );
  if (ext === 'csv')
    return (
      <>
        <small>First 100 rows · 40 columns</small>
        <table>
          <tbody>
            {Papa.parse(text, { preview: 100 }).data.map((row, i) => (
              <tr key={i}>
                {row.slice(0, 40).map((value, j) => (
                  <td className="border p-2" key={j}>
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  const language = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'javascript',
    tsx: 'javascript',
    py: 'python',
    c: 'cpp',
    cpp: 'cpp',
    java: 'java',
    html: 'xml',
    svg: 'xml',
    sql: 'sql',
    json: 'javascript',
  }[ext];
  if (!language) return <pre>{text}</pre>;
  // highlight.js escapes input and emits only its own token markup.
  return (
    <pre>
      <code
        className="hljs"
        dangerouslySetInnerHTML={{ __html: hljs.highlight(text, { language }).value }}
      />
    </pre>
  );
}

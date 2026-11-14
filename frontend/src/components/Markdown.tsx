import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';

/**
 * Hiển thị Markdown của người dùng một cách an toàn:
 * - react-markdown không render HTML thô; rehype-sanitize lọc thêm thuộc tính/thẻ nguy hiểm
 * - bỏ ảnh (tránh tải tài nguyên bên ngoài), liên kết mở tab mới với rel an toàn
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-lite">
      <ReactMarkdown
        rehypePlugins={[rehypeSanitize]}
        disallowedElements={['img']}
        unwrapDisallowed
        components={{
          a: ({ href, children: c }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow">
              {c}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

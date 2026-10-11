import ReactMarkdown from 'react-markdown';
import styles from './Markdown.module.css';

type MarkdownProps = {
	content: string;
};

export default function Markdown({ content }: MarkdownProps) {
	return (
		<div className={styles.content}>
			<ReactMarkdown>{content}</ReactMarkdown>
		</div>
	);
}

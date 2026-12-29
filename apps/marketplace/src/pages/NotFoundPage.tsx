import { Link } from 'react-router-dom';
import { Container, Empty } from '../components/ui';

export function NotFoundPage({ what = 'Page' }: { what?: string }) {
  return (
    <Container className="py-20">
      <Empty title={`${what} not found`}>
        It may have sold or been taken down.{' '}
        <Link to="/art" className="font-medium text-stone-900 underline">
          Browse all art
        </Link>
      </Empty>
    </Container>
  );
}

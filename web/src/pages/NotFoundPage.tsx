import { Link } from 'react-router-dom';
import { Empty } from '../components/Bits';

export default function NotFoundPage() {
  return (
    <Empty>
      <h1 style={{ fontSize: 22, marginBottom: 8 }}>페이지를 찾을 수 없어요</h1>
      <p>주소가 바뀌었거나 삭제된 글일 수 있어요.</p>
      <Link to="/" className="btn btn-primary" style={{ marginTop: 16 }}>
        트렌딩으로 가기
      </Link>
    </Empty>
  );
}

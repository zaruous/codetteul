import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
// Pretendard 가변 글꼴 동적 서브셋: 쓰는 글자 묶음만 내려받는다(사내망 CDN 의존 없음)
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles.css';
// 테마: 기본 규칙 뒤에 읽혀 덮는다. 고른 테마의 규칙만 적용된다(lib/theme.ts)
import './styles/theme-dark.css';
import './styles/theme-editorial.css';
import './styles/theme-bento.css';
import './lib/theme';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

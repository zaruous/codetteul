import type { CSSProperties } from 'react';
import { typeFace, type TypeIconKey } from '../data/categories';
import { displayUrl } from '../data/files';
import type { Work } from '../data/types';
import { useTheme } from '../lib/theme';
import {
  IconBolt,
  IconBook,
  IconBox,
  IconCap,
  IconChart,
  IconCode,
  IconFlask,
  IconGamepad,
  IconGauge,
  IconLayers,
  IconRocket,
  IconServer,
  IconTerminal,
} from './Icons';
import '../styles/thumb.css';

const TYPE_ICONS: Record<TypeIconKey, typeof IconCode> = {
  bolt: IconBolt,
  box: IconBox,
  layers: IconLayers,
  server: IconServer,
  chart: IconChart,
  book: IconBook,
  terminal: IconTerminal,
  rocket: IconRocket,
  gauge: IconGauge,
  cap: IconCap,
  flask: IconFlask,
  gamepad: IconGamepad,
  code: IconCode,
};

interface Props {
  work: Pick<Work, 'images' | 'primaryType'>;
  /** square: 순위·목록 행의 작은 정사각형, banner: 카드 머리(부모 비율을 채움, 단독이면 16:10) */
  variant?: 'square' | 'banner';
  /** square 한 변(px) */
  size?: number;
  /**
   * 캡처 이미지의 대체 글. 제목이 바로 옆에 있으면 비워 둔다(기본값).
   * 생성된 얼굴은 장식이라 언제나 화면 읽기에서 숨긴다.
   */
  alt?: string;
}

/**
 * 작업물의 얼굴. 첫 캡처가 있으면 캡처, 없으면 대표 유형 색 그러데이션 + 유형 선 아이콘.
 */
export function WorkThumb({ work, variant = 'square', size = 48, alt = '' }: Props) {
  const theme = useTheme();
  const cls = `wthumb wthumb-${variant}`;
  const style = (variant === 'square' ? { '--wthumb-size': `${size}px` } : {}) as CSSProperties;
  const cap = work.images[0];

  if (cap) {
    return (
      <span className={cls} style={style}>
        <img
          src={displayUrl(cap)}
          alt={alt}
          loading="lazy"
          decoding="async"
          {...(variant === 'square' ? { width: size, height: size } : {})}
        />
      </span>
    );
  }

  const face = typeFace(work.primaryType, theme);
  const Icon = TYPE_ICONS[face.icon];
  return (
    <span
      className={cls + ' wthumb-face'}
      style={{ ...style, '--face-from': face.from, '--face-to': face.to, '--face-ink': face.ink } as CSSProperties}
      aria-hidden="true"
    >
      {variant === 'banner' && (
        <span className="wthumb-mark">
          <Icon size={132} />
        </span>
      )}
      <span className="wthumb-icon">
        <Icon size={variant === 'banner' ? 34 : Math.round(size * 0.46)} />
      </span>
    </span>
  );
}

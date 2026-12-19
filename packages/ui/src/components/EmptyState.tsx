import type { ReactNode } from 'react';

export type EmptyStateProps = {
  imageSrc: string;
  imageAlt?: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  imageWidth?: number;
  imageHeight?: number;
};

export function EmptyState({
  imageSrc,
  imageAlt = '',
  title,
  description,
  action,
  imageWidth = 160,
  imageHeight = 160,
}: EmptyStateProps) {
  const decorative = imageAlt === '';
  return (
    <div className="tf-empty-state">
      {/* eslint-disable-next-line @next/next/no-img-element -- componente compartilhado (UI) sem dependencia de next/image */}
      <img
        src={imageSrc}
        alt={imageAlt}
        aria-hidden={decorative ? true : undefined}
        width={imageWidth}
        height={imageHeight}
        className="tf-empty-state__image"
        loading="lazy"
        decoding="async"
      />
      <h2 className="tf-empty-state__title">{title}</h2>
      {description ? <p className="tf-empty-state__desc">{description}</p> : null}
      {action ? <div className="tf-empty-state__action">{action}</div> : null}
    </div>
  );
}

import React from 'react';
import { ELEMENT_ICON, ELEMENT_ICON_FILTERS } from '@/lib/elementVisuals';

interface ElementIconProps {
  /** `Element` value. Rover has no icon of its own and renders nothing. */
  element: string;
  className?: string;
}

/** Element glyph tinted in its site colour, decorative so the control around it carries the name */
export const ElementIcon: React.FC<ElementIconProps> = ({ element, className = 'h-5 w-5' }) => {
  const src = ELEMENT_ICON[element];
  if (!src) return null;
  return <img src={src} alt="" className={className} style={{ filter: ELEMENT_ICON_FILTERS[`${element} DMG`] }} />;
};

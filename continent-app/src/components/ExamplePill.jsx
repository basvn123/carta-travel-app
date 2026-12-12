import React from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Button } from './ui/index.js';
import './ExamplePill.css';

/**
 * "See an example" (K1 Reizen round 3, comp v8 "Voorbeeld", owner V9/W5):
 * one look on every tab, the whole-pill Europa had. A full-width 52 px sand
 * pill with a bold label, no icon and no hairline, under the main button.
 *
 *   onClick, label (default mt.seeExample), className, extra Button props
 */
export function ExamplePill({ onClick, label = '', className = '', ...rest }) {
  const { t } = useI18n();
  return (
    <Button variant="quiet" block haptic="tick" className={`ex-pill${className ? ` ${className}` : ''}`} data-foot="quiet" onClick={onClick} {...rest}>
      {label || t('mt.seeExample')}
    </Button>
  );
}

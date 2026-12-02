import React from 'react';
import { StatusDot } from '../StatusDot/StatusDot';
import type { StatusDotType } from '../StatusDot/StatusDot';
import './Tag.css';

export interface TagProps {
  children: React.ReactNode;
  /** Optional icon element, e.g. <Icon name="..." /> */
  icon?: React.ReactNode;
  /** Optional status dot shown before the label. */
  dotStatus?: StatusDotType;
  /** Called when the remove ("x") action is clicked. If omitted, no remove icon is shown. */
  onRemove?: () => void;
  className?: string;
}

export const Tag = ({ children, icon, dotStatus, onRemove, className }: TagProps) => {
  const classes = ['mg-tag', className || ''].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      {icon && <span className="mg-tag__icon">{icon}</span>}
      {dotStatus && <StatusDot type={dotStatus} />}
      <span className="mg-tag__text">{children}</span>
      {onRemove && (
        <button type="button" className="mg-tag__remove" onClick={onRemove} aria-label="Remove">
          <svg aria-hidden="true" viewBox="0 0 12 12" fill="currentColor">
            <path d="M6 12a6 6 0 1 1 6-6 6 6 0 0 1-6 6zM6 1a5 5 0 1 0 5 5 5 5 0 0 0-5-5z" />
            <path d="M3.64 7.648l4.003-4.003.707.707-4.002 4.003z" />
            <path d="M3.64 4.352l.708-.707L8.35 7.648l-.707.707z" />
          </svg>
        </button>
      )}
    </div>
  );
};

export default Tag;

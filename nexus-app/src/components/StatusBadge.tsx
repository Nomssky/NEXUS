import React from 'react';
import { statusLabel } from '../lib/format';

interface StatusBadgeProps {
  state: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ state }) => (
  <span className="badge" data-state={state}>
    {statusLabel(state)}
  </span>
);

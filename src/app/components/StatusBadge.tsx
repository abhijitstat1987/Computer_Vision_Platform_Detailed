interface StatusBadgeProps {
  status: string;
  variant?: 'camera' | 'violation' | 'severity';
}

export function StatusBadge({ status, variant = 'camera' }: StatusBadgeProps) {
  const getStyles = () => {
    if (variant === 'camera') {
      const styles = {
        ONLINE: 'bg-green-500/10 text-green-700 border-green-500/20',
        OFFLINE: 'bg-red-500/10 text-red-700 border-red-500/20',
        DEGRADED: 'bg-yellow-500/10 text-yellow-700 border-yellow-500/20',
        TAMPERING_DETECTED: 'bg-orange-500/10 text-orange-700 border-orange-500/20'
      };
      return styles[status as keyof typeof styles] || styles.OFFLINE;
    }

    if (variant === 'severity') {
      const styles = {
        CRITICAL: 'bg-red-500 text-white border-red-600',
        HIGH: 'bg-orange-500 text-white border-orange-600',
        MEDIUM: 'bg-yellow-500 text-gray-900 border-yellow-600',
        LOW: 'bg-blue-500 text-white border-blue-600'
      };
      return styles[status as keyof typeof styles] || '';
    }

    if (variant === 'violation') {
      const styles = {
        OPEN: 'bg-red-500/10 text-red-700 border-red-500/20',
        ACKNOWLEDGED: 'bg-blue-500/10 text-blue-700 border-blue-500/20',
        IN_PROGRESS: 'bg-yellow-500/10 text-yellow-700 border-yellow-500/20',
        RESOLVED: 'bg-green-500/10 text-green-700 border-green-500/20',
        FALSE_POSITIVE: 'bg-gray-500/10 text-gray-700 border-gray-500/20'
      };
      return styles[status as keyof typeof styles] || '';
    }

    return '';
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStyles()}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

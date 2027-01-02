export const getProgressBarColor = (percentage) => {
    if (percentage < 40) return '#10b981';
    if (percentage < 70) return '#3b82f6';
    if (percentage < 90) return '#f59e0b';
    return '#ef4444';
};

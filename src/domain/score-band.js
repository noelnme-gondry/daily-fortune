// One set of thresholds for the score, interpretation and replay checks.
export const bandOf = (s) => (s >= 75 ? 'high' : s >= 60 ? 'good' : s >= 45 ? 'mid' : 'low');

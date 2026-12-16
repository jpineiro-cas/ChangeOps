export function getClassificationBadgeClasses(classification: string): string {
  switch (classification) {
    case 'Minor':
    case 'Standard':
      return 'bg-emerald-100 text-emerald-800';
    case 'Major':
      return 'bg-purple-100 text-purple-800';
    case 'Emergency':
      return 'bg-rose-100 text-rose-800';
    case 'Proposal':
    case 'Unknown / not specified':
      return 'bg-slate-100 text-slate-700';
    default:
      return 'bg-blue-100 text-blue-800';
  }
}

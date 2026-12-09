/**
 * Team and guide shown on the About page. Placeholders: replace with the real names before the viva.
 */
export const PROJECT = {
  course: 'Mini project BAD586',
  department: 'Department of Artificial Intelligence and Data Science',
  institution: 'Institution name',
  year: 'Academic year',
} as const;

export const TEAM: readonly { name: string; role?: string }[] = [
  { name: 'Team member 1' },
  { name: 'Team member 2' },
  { name: 'Team member 3' },
];

export const GUIDE = { name: 'Guide name', title: 'Designation, department' } as const;

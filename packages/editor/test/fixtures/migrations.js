// Revision 1 called the title `heading`; revision 2 renames it.
export const migrations = [
  {
    version: 2,
    changelog: 'Renamed heading to title.',
    lossy: false,
    migrate: ({ heading, ...rest }) => ({ ...rest, title: heading }),
  },
];

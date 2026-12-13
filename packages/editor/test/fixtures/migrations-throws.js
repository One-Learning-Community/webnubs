// A revision-2 step that raises: the chain stops at revision 1.
export const migrations = [
  {
    version: 2,
    changelog: 'Renamed heading to title.',
    lossy: false,
    migrate: () => {
      throw new Error('this step cannot read the old shape');
    },
  },
];

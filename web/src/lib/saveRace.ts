/** A response may arrive after the user has continued editing. Keep that newer draft. */
export function draftChangedSinceSave(submitted: string, current: string): boolean {
  return submitted !== current;
}

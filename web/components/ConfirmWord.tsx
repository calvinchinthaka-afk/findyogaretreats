/** Typing CANCEL first, so a full refund is never sent by a slip of the finger. Checked again on the server. */
export function ConfirmWord({ id }: { id: string }) {
  return <div className="fld"><label htmlFor={id}>Type CANCEL to confirm</label><input id={id} name="confirm_word" required autoComplete="off" autoCapitalize="characters" spellCheck={false} pattern="\s*[Cc][Aa][Nn][Cc][Ee][Ll]\s*" title="Type the word CANCEL" /></div>;
}

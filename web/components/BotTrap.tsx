/** Two hidden fields that people never see. Robots fill in the first, or send the form sooner than anyone can type. */
export function BotTrap() {
  return (
    <>
      <input type="hidden" name="at" value={Date.now()} />
      <span className="visually-hidden" aria-hidden="true"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></span>
    </>
  );
}

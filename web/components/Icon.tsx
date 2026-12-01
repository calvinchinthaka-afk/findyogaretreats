export function Icon({ name, style }: { name: string; style?: React.CSSProperties }) {
  return <svg className="icon" style={style} aria-hidden="true"><use href={`#i-${name}`} /></svg>;
}

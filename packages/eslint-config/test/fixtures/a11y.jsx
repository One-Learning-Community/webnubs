// Accessibility violations the shared config must report in a JSX file.
export function Bad(props) {
  return (
    <div>
      <div role="radio" onClick={props.f} />
      <img src={props.s} />
    </div>
  );
}

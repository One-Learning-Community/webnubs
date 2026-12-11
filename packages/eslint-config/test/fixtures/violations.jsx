// Every line here is a violation the shared config must report in a JSX file.
export function Bad(props) {
  return (
    <div>
      <p innerHTML={props.markup} />
      <span prop:innerHTML={props.markup} />
    </div>
  );
}

export function alsoBad(element, markup) {
  element.innerHTML = markup;
}

export function framed(props) {
  return <iframe srcdoc={props.markup} />;
}

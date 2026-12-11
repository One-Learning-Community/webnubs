// The same markup-string sink, in TypeScript JSX.
export function Bad(props: { markup: string }) {
  return (
    <div>
      <p innerHTML={props.markup} />
      <span prop:innerHTML={props.markup} />
    </div>
  );
}

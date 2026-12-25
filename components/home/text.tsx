import { Fragment } from "react";

/** A sentence whose words arrive one by one. *Stars* set a word in the serif. The spaces are real, so it reads and copies as text. */
export function Words({ text }: { text: string }) {
  return text.split(/\s+/).map((word, i) => {
    const serif = word.startsWith("*");
    return (
      <Fragment key={i}>
        {i > 0 && " "}
        <span data-word className={serif ? "serif" : undefined}>
          {word.replaceAll("*", "")}
        </span>
      </Fragment>
    );
  });
}

/** A figure whose digits arrive one by one. Read out as one number. */
export function Digits({ value }: { value: string }) {
  return (
    <>
      <span className="sr-only">{value}</span>
      <span aria-hidden>
        {[...value].map((c, i) => (
          <span key={i} data-digit>
            {c}
          </span>
        ))}
      </span>
    </>
  );
}

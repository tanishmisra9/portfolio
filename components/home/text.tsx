import { Fragment } from "react";

/** A sentence whose words arrive one by one. *Stars* set a word in bold, except in `stored` text from /admin, where a star is a star. A no-break space keeps two words together. The spaces are real, so it reads and copies as text. */
export function Words({ text, stored = false }: { text: string; stored?: boolean }) {
  return text.split(/[ \n]+/).map((word, i) => {
    const bold = !stored && word.startsWith("*");
    return (
      <Fragment key={i}>
        {i > 0 && " "}
        <span data-word className={bold ? "bold" : undefined}>
          {stored ? word : word.replaceAll("*", "")}
        </span>
      </Fragment>
    );
  });
}

/** A line whose letters move one by one, but wrap as words. Read out as one text. */
export function Letters({ text }: { text: string }) {
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.split(/\s+/).map((word, i) => (
          <Fragment key={i}>
            {i > 0 && " "}
            <span className="whole">
              {[...word].map((c, j) => (
                <span key={j} data-letter>
                  {c}
                </span>
              ))}
            </span>
          </Fragment>
        ))}
      </span>
    </>
  );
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

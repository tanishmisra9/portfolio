import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { PublishedData } from "@/lib/admin/publish";
import { FooterContent } from "@/components/site-footer";
import { SOFT_BRIGHTEN, SOFT_FILL_GROUP, SoftFill } from "@/components/ui/soft-fill";
import { Tooltip } from "@/components/ui/tooltip";
import { HOVER_FILL_LINK, HoverFill } from "@/components/ui/hover-fill";
import { homeContent, STORY, wallPhotos, type Row, type WallPhoto } from "./content";
import { LETTER_GAP, LETTERS, NAME } from "./engine/letters";
import { HomeClient } from "./home-client";
import { ToEnd } from "./to-end";
import { Digits, Words } from "./text";
import "./home.css";

const external = { target: "_blank", rel: "noopener noreferrer" };

const goClass = `${HOVER_FILL_LINK} inline-block px-3 py-1.5 font-medium`;

/** A link in a scene: the same as in the menu and the footer, plain until the fill rises under it. */
function Go({ href, tip, children }: { href: string; tip: string; children: string }) {
  return (
    <Tooltip label={tip} className="-ml-3">
      {href.startsWith("/") ? (
        <Link className={goClass} href={href}>
          <HoverFill>{children}</HoverFill>
        </Link>
      ) : (
        <a className={goClass} href={href} {...external}>
          <HoverFill>{children}</HoverFill>
        </a>
      )}
    </Tooltip>
  );
}

/** The opening name before any script runs. The engine takes over from these letters, at the length they have reached. */
function Name() {
  return (
    <div data-el="name" aria-hidden>
      {NAME.map((word) => (
        <div key={word} style={{ gap: LETTER_GAP }}>
          {[...word].map((char, i) => (
            <svg key={i} viewBox={`0 0 ${LETTERS[char].w} ${LETTERS[char].h}`} preserveAspectRatio="none" style={{ flexGrow: LETTERS[char].w }}>
              <path d={LETTERS[char].d} />
            </svg>
          ))}
        </div>
      ))}
    </div>
  );
}

/** A small line and a big one, which only make sense together. A heading read out on its own says both. */
function Title({ before, name, el }: { before: string; name: string; el: string }) {
  return (
    <>
      <p className="before" data-line aria-hidden>
        {before}
      </p>
      <h2 className="name" data-el={el} aria-label={`${before} ${name}`} data-line>
        {name}
      </h2>
    </>
  );
}

function Entry({ row, as }: { row: Row; as: "li" | "div" }) {
  const Tag = as;
  const body = (
    <>
      {row.href && <SoftFill />}
      <div>
        <h3>
          <Words text={row.name} stored />
        </h3>
        {row.note && <p className="quiet">{row.note}</p>}
      </div>
      <div>
        {row.line && <p className={SOFT_BRIGHTEN}>{row.line}</p>}
        {row.small && <p className="quiet">{row.small}</p>}
      </div>
    </>
  );
  return (
    <Tag data-entry>
      {row.href ? (
        <a className={`entry linked ${SOFT_FILL_GROUP}`} href={row.href} {...external}>
          {body}
        </a>
      ) : (
        <div className="entry">{body}</div>
      )}
    </Tag>
  );
}

function Sheet({ id, rows }: { id: keyof typeof STORY.index; rows: Row[] }) {
  return (
    <section id={id} data-sheet={id}>
      <div className="inner">
        <h2>
          <Words text={STORY.index[id]} />
        </h2>
        <ol className="rows">
          {rows.map((row) => (
            <Entry key={row.id} row={row} as="li" />
          ))}
        </ol>
      </div>
    </section>
  );
}

function Photo({ photo }: { photo: WallPhoto }) {
  const ratio = photo.width / photo.height;
  // As tall as its row can get (see scenes/photos.ts), plus the room it needs while it is still zoomed in.
  const width = (height: string) => `calc(${height} * ${(ratio * 1.12).toFixed(2)})`;
  return (
    <Link href={`/photos/${photo.album}`} prefetch={false} data-ratio={ratio.toFixed(4)} tabIndex={photo.first ? undefined : -1} style={{ "--ratio": ratio } as CSSProperties}>
      <span>
        <Image src={photo.src} alt={photo.alt} fill draggable={false} sizes={`(min-aspect-ratio: 105/100) ${width("min(39vh, 24vw)")}, ${width("min(25vh, 49vw)")}`} />
      </span>
    </Link>
  );
}

/**
 * The home page. Everything it says is plain markup rendered here, from the published content; `engine/` only moves it and
 * draws behind it. `data-el` names what the engine looks up, `data-off` marks a scene that is not on screen.
 */
export function HomePage({ data, version }: { data: PublishedData; version: string }) {
  const { portfolio } = data, home = homeContent(portfolio), photos = wallPhotos(data.collections);
  const { f1, telogify, coffee, candle, toyota } = STORY;
  const read = ({ slug, label }: { slug: string; label: string }) => {
    const post = data.posts.find((p) => p.slug === slug);
    return post && <Go href={`/thoughts/${slug}`} tip={`My post: ${post.title}`}>{label}</Go>;
  };
  const sheets = (["projects", "experience", "education", "certifications"] as const).filter((id) => home[id].length > 0);

  return (
    <HomeClient className="home" skills={home.skills} steps={toyota.steps}>
      <main id="main-content" tabIndex={-1} data-el="track">
        <i data-el="small" aria-hidden />
        <i data-el="large" aria-hidden />
        {/* Where links to a section land. The engine moves them to the right height. */}
        {["about", "telogify", "candle", "toyota", ...(home.skills.length ? ["skills"] : []), ...(photos.length ? ["photos"] : []), "contact"].map((id) => (
          <i key={id} id={id} data-stop={id === "about" ? "top" : id} aria-hidden />
        ))}

        <div data-el="stage">
          <canvas data-el="back" aria-hidden />
          <section className="scene" data-el="hero">
            <h1 className="sr-only">Tanish Misra</h1>
            <p data-el="hero-text">
              {home.hero.line}
              {home.hero.small && (
                <small>
                  {home.hero.small}
                </small>
              )}
              <ToEnd />
            </p>
          </section>
          <Name />
          <div data-el="deep" data-off aria-hidden />
          <canvas data-el="mid" data-off aria-hidden />
          <section className="scene" data-el="f1" data-off>
            <h2>{f1.title}</h2>
            <div className="go">
              <Go href={f1.link.href} tip={f1.link.tip}>
                {f1.link.label}
              </Go>
            </div>
          </section>
          <section className="scene" data-el="telogify" data-off>
            <p data-el="telogify-before">{telogify.before}</p>
            <h2 data-el="telogify-name">{telogify.name}</h2>
            <p className="say" data-el="telogify-line">
              <Words text={telogify.line} />
            </p>
          </section>
          <section className="scene" data-el="season" data-off>
            <div data-el="season-page">
              <p className="lead">{telogify.season}</p>
              {telogify.figures.map((x) => (
                <dl key={x.label}>
                  <dt>{x.label}</dt>
                  <dd>
                    <Digits value={x.value} />
                  </dd>
                </dl>
              ))}
              <div className="source">
                <p>{telogify.source}</p>
                {home.telogify.stack && <p className="stack">{home.telogify.stack}</p>}
                <div className="links">
                  <Go href={telogify.link.href} tip={telogify.link.tip}>
                    {telogify.link.label}
                  </Go>
                  {read(telogify.post)}
                </div>
              </div>
            </div>
          </section>
          <section className="scene" data-el="coffee-line" data-off>
            <h2>
              {coffee.line.map((word, i) => (
                <span key={word}>
                  {i > 0 && " "}
                  {(i === 2 || i === 4) && <br className="tall" />}
                  {i === 3 && <br className="wide" />}
                  <span data-word>{word}</span>
                </span>
              ))}
            </h2>
          </section>
          <canvas data-el="front" data-off aria-hidden />
          <section className="scene" data-el="coffee" data-off>
            {coffee.facts.map((x) => (
              <dl key={x.label} data-fact>
                <dt>{x.label}</dt>
                <dd className={/^[a-z]/i.test(x.value) ? "word" : undefined}>
                  <Digits value={x.value} />
                </dd>
                {x.notes.length > 0 && (
                  <dd className="notes">
                    {x.notes.map((n) => (
                      <span key={n}>{n}</span>
                    ))}
                  </dd>
                )}
              </dl>
            ))}
          </section>
          <section className="scene" data-el="candle" data-off>
            <div className="text">
              <Title before={candle.before} name={candle.name} el="candle-name" />
              <div className="turns">
                <p className="say" data-line data-words data-to="1.16">
                  <Words text={candle.what} />
                </p>
                <div>
                  <p className="say" data-line data-words data-from="1.03">
                    <Words text={candle.adopted} />
                  </p>
                  <div className="links" data-line data-from="1.18">
                    <Go href={home.candle.press} tip="The foundation’s announcement">
                      Read the press release
                    </Go>
                    <Go href={home.candle.site} tip="Open the site in a new tab">
                      Visit Candle
                    </Go>
                    {read(candle.post)}
                  </div>
                  {home.candle.stack && (
                    <p className="stack" data-line data-from="1.18">
                      {home.candle.stack}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
          <section className="scene" data-el="toyota" data-off>
            <div className="text">
              <Title before={toyota.build.before} name={toyota.build.name} el="toyota-name" />
              <p className="say" data-line data-words>
                <Words text={toyota.build.line} />
              </p>
            </div>
          </section>
          <section className="scene" data-el="retry" data-off>
            <div className="text">
              <Title before={toyota.retry.before} name={toyota.retry.name} el="retry-name" />
              {toyota.retry.lines.map((line) => (
                <p key={line} className="lead" data-line data-words>
                  <Words text={line} />
                </p>
              ))}
              <div className="links" data-line>
                {read(toyota.post)}
              </div>
            </div>
          </section>
          <section className="scene" data-el="skills" data-off hidden={home.skills.length === 0}>
            <div className="text">
              <h2 className="name" data-line>
                <span className="sr-only">{STORY.skills.join(" ")}</span>
                <span aria-hidden>
                  {STORY.skills[0]}{" "}
                  <span data-el="kind">
                    <span>{home.skills[0]?.name}</span>
                  </span>{" "}
                  <span className="rest">{STORY.skills[1]}</span>
                </span>
              </h2>
              {/* The keyboard is a drawing. This is what it says, for everyone who cannot see it. */}
              <ul data-el="skill-list" data-line>
                {home.skills.map((g) => (
                  <li key={g.name}>
                    <span>{g.name}:</span> {g.keys.map((k) => k.label).join(", ")}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        <div data-el="index">
          {sheets.map((id) => (
            <Sheet key={id} id={id} rows={home[id]} />
          ))}
          <i data-el="index-lip" data-tone={sheets.at(-1) ?? "projects"} aria-hidden />
        </div>

        <div data-el="last">
          <section className="scene" data-el="photos" data-off hidden={photos.length === 0}>
            <h2 data-el="photos-heading">
              <Words text={STORY.photos.title} />
            </h2>
            <div data-el="wall" hidden>
              {photos.map((p) => (
                <Photo key={p.src} photo={p} />
              ))}
            </div>
            <div data-el="photos-all">
              <Go href="/photos" tip="Every album">
                {STORY.photos.all}
              </Go>
            </div>
          </section>
          <canvas data-el="land" data-off width={1} height={1} aria-hidden />
          <footer className="scene" data-el="contact" role="contentinfo" data-off>
            <FooterContent social={portfolio.social} version={version} />
          </footer>
        </div>
      </main>
    </HomeClient>
  );
}

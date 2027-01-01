import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { PublishedData } from "@/lib/admin/publish";
import { FooterContent } from "@/components/site-footer";
import { SOFT_BRIGHTEN, SOFT_FILL_GROUP, SoftFill } from "@/components/ui/soft-fill";
import { Tooltip } from "@/components/ui/tooltip";
import { HOVER_FILL_LINK, HoverFill } from "@/components/ui/hover-fill";
import { credentialNote, homeContent, STORY, wallPhotos, type Row, type WallPhoto } from "./content";
import { LETTERS, NAME, TRACK } from "./engine/letters";
import { HomeClient } from "./home-client";
import { UpLink } from "./up-link";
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

/** The opening name before any script runs. The engine takes over from these letters, from wherever they are. */
function Name() {
  return (
    <div data-el="name" aria-hidden>
      {NAME.map((word) => (
        <div key={word}>
          {[...word].map((char, i) => {
            const { w, h, x, adv, d } = LETTERS[char];
            return (
              <svg key={i} viewBox={`0 0 ${w} ${h}`} style={{ "--w": w, "--h": h, "--x": x, "--r": adv - w - x + TRACK } as React.CSSProperties}>
                <path d={d} />
              </svg>
            );
          })}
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

function Projects({ rows }: { rows: Row[] }) {
  return (
    <section id="projects" data-sheet="projects">
      <div className="inner">
        <h2>
          <Words text={STORY.projects.title} />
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

function Journey({ linkedin }: { linkedin?: string }) {
  const { title, eras, aside } = STORY.journey;
  // Three colors take turns, so any number of periods works. Each band fades in from the one before it.
  const tint = (i: number) => `var(--e${(Math.max(0, i) % 3) + 1})`;
  return (
    <section id="journey" data-sheet="journey">
      <div className="inner">
        <h2>
          <Words text={title} />
        </h2>
        {/* The camera's room: engine/scenes/memory.ts holds the view still and moves through these. */}
        <div className="moments">
          <div className="view">
            <div className="world">
              {eras.map((steps, i) => (
                  <ol key={i} className="era" data-era={i % 3} style={{ "--from": tint(i - 1), "--to": tint(i) } as CSSProperties}>
                    {steps.map((x) => (
                      <li key={x.head} data-entry className="step">
                        <p className="date">
                          <Words text={x.date} />
                        </p>
                        <div>
                          <h3>
                            <Words text={x.head} />
                          </h3>
                          <p>{x.line}</p>
                          <p className="quiet">{x.meta}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
              ))}
              <div className="aside" style={{ "--from": tint(eras.length - 1), "--to": tint(eras.length - 1) } as CSSProperties} data-entry>
                <h3>
                  <Words text={aside.title} />
                </h3>
                <ul>
                  {aside.credentials.map((x) => (
                    <li key={x.title}>
                      {x.href ? (
                        <Tooltip label="See the certificate, in a new tab">
                          <a href={x.href} {...external}>
                            {x.title}
                          </a>
                        </Tooltip>
                      ) : (
                        <span>{x.title}</span>
                      )}
                      <span className="quiet">{credentialNote(x)}</span>
                    </li>
                  ))}
                </ul>
                {linkedin && (
                  <p className="links">
                    <Go href={linkedin} tip="My LinkedIn profile, in a new tab">
                      {aside.link}
                    </Go>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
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

  return (
    <HomeClient className="home" skills={home.skills} steps={toyota.steps}>
      <UpLink />
      <main id="main-content" tabIndex={-1} data-el="track">
        <i data-el="small" aria-hidden />
        <i data-el="large" aria-hidden />
        {/* Where links to a section land. The engine moves them to the right height. */}
        {["about", "experience", "education", "certifications", "telogify", "candle", "toyota", ...(home.skills.length ? ["skills"] : []), ...(photos.length ? ["photos"] : []), "contact"].map((id) => (
          <i key={id} id={id} data-stop={id === "about" ? "top" : id === "experience" || id === "education" || id === "certifications" ? "journey" : id} aria-hidden />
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
            </p>
          </section>
          <Name />
          <div data-el="deep" data-off aria-hidden />
          <canvas data-el="mid" data-off aria-hidden />
          <section className="scene" data-el="f1" data-off>
            <h2>{f1.title}</h2>
          </section>
          <section className="scene" data-el="telogify" data-off>
            <p data-el="telogify-before">{telogify.before}</p>
            <h2 data-el="telogify-name">{telogify.name}</h2>
            <p className="say" data-el="telogify-line">
              <Words text={telogify.line} />
            </p>
          </section>
          {/* How it works, on a lap (engine/scenes/lap.ts). */}
          <section className="scene" data-lap="why" data-off>
            <div className="text">
              <p className="say" data-line data-words>
                <Words text={telogify.why} />
              </p>
            </div>
          </section>
          {telogify.steps.map((x) => (
            <section key={x.value} className="scene" data-lap="step" data-off>
              <div className="text">
                <p className="value" data-line>
                  <Digits value={x.value} />
                </p>
                <p className="lead" data-line data-words>
                  <Words text={x.line} />
                </p>
              </div>
            </section>
          ))}
          <section className="scene" data-el="season" data-off>
            <div data-el="season-page">
              <p className="heard">{telogify.heard}</p>
              {telogify.quotes.map((q) => (
                <figure key={q.who} className="said">
                  <blockquote>
                    <Words text={`“${q.text}”`} />
                  </blockquote>
                  <figcaption>{q.who}</figcaption>
                </figure>
              ))}
              <div className="source">
                {home.telogify.stack && <p className="stack">{home.telogify.stack}</p>}
                <div className="links">
                  <Go href={telogify.link.href} tip={telogify.link.tip}>
                    {telogify.link.label}
                  </Go>
                  {read(telogify.post)}
                  <Go href={f1.link.href} tip={f1.link.tip}>
                    {f1.link.label}
                  </Go>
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
              <div key={x.label} data-fact>
                <p className="value">
                  <Digits value={x.value} />
                </p>
                <p className="label">{x.label}</p>
                {"note" in x && <p className="note">{x.note}</p>}
              </div>
            ))}
          </section>
          <section className="scene" data-el="candle" data-off>
            <div className="text">
              <Title before={candle.before} name={candle.name} el="candle-name" />
              <div className="turns">
                <p className="say" data-line data-words data-to="1.3">
                  <Words text={candle.what} />
                </p>
                <div>
                  <p className="say" data-line data-words data-from="1.17">
                    <Words text={candle.adopted} />
                  </p>
                  <div className="links" data-line data-from="1.32">
                    <Go href={home.candle.press} tip="The foundation’s announcement">
                      Read the press release
                    </Go>
                  </div>
                  <div className="links" data-line data-from="1.36">
                    <Go href={home.candle.site} tip="Open the site in a new tab">
                      Visit Candle
                    </Go>
                    {read(candle.post)}
                  </div>
                  {home.candle.stack && (
                    <p className="stack" data-line data-from="1.38">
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
            </div>
          </section>
          <section className="scene" data-el="payoff" data-off>
            <div className="text">
              <i data-el="payoff-tick" aria-hidden />
              <p className="before" data-line data-words data-from="0.6">
                <Words text={toyota.payoff.was} />
              </p>
              {/* Counts down from 3 hours with the scroll (engine/scenes/toyota.ts). */}
              <p className="now" data-line data-from="0">
                <span className="sr-only">{toyota.payoff.now}</span>
                <span data-el="saved" aria-hidden>
                  {toyota.payoff.now}
                </span>
              </p>
              <p className="lead" data-line data-from="0.06">
                {toyota.payoff.line}
              </p>
              <div className="links" data-line data-from="0.9">
                {read(toyota.post)}
              </div>
            </div>
          </section>
          <section className="scene" data-el="skills" data-off hidden={home.skills.length === 0}>
            <div className="text">
              <h2 className="name" data-line>
                {STORY.skills}
              </h2>
              {/* Repeats a line of the list below. */}
              <div className="kind" data-line aria-hidden>
                <span data-el="kind">
                  <span>{home.skills[0]?.name}</span>
                </span>
              </div>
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
          {home.projects.length > 0 && <Projects rows={home.projects} />}
          <Journey linkedin={home.linkedin} />
          <i data-el="index-lip" data-tone="journey" aria-hidden style={{ background: `var(--e${((STORY.journey.eras.length - 1) % 3) + 1})` }} />
        </div>

        <div data-el="last">
          <section className="scene" data-el="photos" data-off hidden={photos.length === 0}>
            <h2 data-el="photos-heading">
              <Words text={STORY.photos.title} />
            </h2>
            {/* The camera "How I got here" was seen through (engine/gl/camera.ts). The photos come up around it. */}
            <div className="rig" aria-hidden>
              <div className="glass" />
            </div>
            <div data-el="wall" hidden>
              {/* The strips of film the photos are on, one a row. */}
              {Array.from({ length: 8 }, (_, i) => <i key={i} aria-hidden hidden />)}
              {photos.map((p) => (
                <Photo key={p.src} photo={p} />
              ))}
            </div>
            {/* The camera's screen, while the photos are seen in one. */}
            <div data-el="lcd" aria-hidden="true">
              <i /><span><em>M</em><b>1/250</b><b>f/1.4</b><b>ISO 200</b><em><u /></em></span>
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

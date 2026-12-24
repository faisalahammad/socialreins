import { platformName, platformOf, PlatformIcon } from "@/components/platform-icons";
import { bioImage, goUrl, hostOf, type PublicBio } from "@/lib/bio";

// What an address says when no page is there, or its page is off: the same words for both.
export function BioMissing() {
  return (
    <>
      <h1 className="font-display text-2xl font-extrabold tracking-tight">No page at this address</h1>
      <p className="text-ink-soft">Either the address is not one of ours, or its owner has turned the page off. Check the link, or ask them for theirs.</p>
    </>
  );
}

// A link in bio page: the brand's name and picture, a line about it and one button for each link. The same markup
// is the public page (a server component, no script) and the editor's live preview, so what is previewed is what
// is published. `api` is brain's public address, which the pictures and the counting redirect live at.
export function BioView({ page, api, preview = false }: { page: PublicBio; api: string; preview?: boolean }) {
  return (
    <div className="grid justify-items-center gap-6 text-center">
      <header className="grid justify-items-center gap-3">
        {page.avatar_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bioImage(api, page.avatar_url)} alt="" width={96} height={96} className="size-24 rounded-full border border-ink/10 object-cover" />
        )}
        <h1 className="font-display text-2xl font-extrabold tracking-tight">{page.title}</h1>
        {page.bio && <p className="max-w-prose whitespace-pre-line text-ink-soft">{page.bio}</p>}
      </header>
      {page.links.length > 0 && (
        <ul className="grid w-full max-w-md gap-3">
          {page.links.map((l) => (
            <li key={l.id}>
              <a
                // In the preview a click goes nowhere and counts nothing: the page is not public yet.
                href={preview ? undefined : goUrl(api, page.handle, l.id)}
                rel="nofollow noopener noreferrer"
                className="flex min-h-12 items-center gap-3 rounded-2xl border border-ink/20 bg-paper px-4 py-3 text-left font-bold text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {l.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={bioImage(api, l.image_url)} alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg object-cover" />
                )}
                <span className="grid min-w-0">
                  <span className="truncate">{l.label}</span>
                  <span className="truncate text-xs font-normal text-ink-soft">{hostOf(l.url)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {!!page.posts?.length && (
        <section aria-labelledby="bio-posts" className="grid w-full max-w-md gap-3">
          <h2 id="bio-posts" className="font-display text-lg font-extrabold tracking-tight">
            Latest posts
          </h2>
          <ul className="grid gap-3">
            {page.posts.map((p) => {
              const network = platformOf(p.platform);
              return (
                <li key={p.url}>
                  <a href={p.url} rel="nofollow noopener noreferrer" className="flex min-h-12 items-center gap-3 rounded-2xl border border-ink/20 bg-paper px-4 py-3 text-left text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2">
                    {p.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={bioImage(api, p.image_url)} alt="" width={56} height={56} loading="lazy" className="size-14 shrink-0 rounded-lg object-cover" />
                    )}
                    <span className="grid min-w-0 gap-1">
                      {p.text && <span className="line-clamp-2 break-words">{p.text}</span>}
                      <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                        {network && <PlatformIcon platform={network} className="size-3.5" />}
                        {p.text ? platformName(p.platform) : `Post on ${platformName(p.platform)}`}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

import { BOOKS } from './bookList.js'

export function Books() {
  return (
    <ol className="grid gap-6 pb-2 sm:grid-cols-3 lg:gap-8">
      {BOOKS.map(({ title, subtitle, front, link }) => (
        <li key={title}>
          <a href={link} target="_blank" rel="noreferrer" className="group block">
            <img
              src={front}
              alt={`Cover of ${title}`}
              className="aspect-[0.7] w-full rounded-r-md object-cover shadow-lg transition-transform group-hover:-translate-y-1"
              loading="lazy"
            />
            <h4 className="mt-4 text-lg font-bold leading-snug text-slate-800">{title}</h4>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          </a>
        </li>
      ))}
    </ol>
  )
}

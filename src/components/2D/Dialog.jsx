import { useEffect, useRef } from 'react'

/**
 * Window on top of the game. The browser keeps the focus in it and closes it with Escape. With `picture` that picture
 * fills a wide window, and the text and the children lie on it. On a narrow window they are above and below it.
 */
export function Dialog({ title, text, onClose, isSmall, picture, children }) {
  const element = useRef()
  useEffect(() => {
    const { current } = element
    current.showModal()
    return () => current.close()
  }, [])
  return (
    <dialog
      ref={element}
      aria-label={title}
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
      onClick={event => event.target === event.currentTarget && onClose()}
      className={`game-dialog pointer-events-auto m-auto max-h-[86vh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl ${
        picture ? 'md:w-fit md:max-w-[calc(100%-2rem)]' : isSmall ? 'max-w-lg' : 'max-w-5xl'
      }`}
    >
      <div className={`relative p-6 ${picture ? 'md:p-0' : 'lg:p-8'}`}>
        <button
          onClick={onClose}
          className="skip-squircle absolute right-4 top-4 z-10 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-800"
        >
          Close
        </button>
        <div
          className={
            picture &&
            'md:pointer-events-none md:absolute md:left-4 md:top-4 md:z-10 md:rounded-xl lg:w-72 md:bg-white/90 md:p-4 md:shadow-md'
          }
        >
          <h2 className={`font-display text-3xl font-bold text-gray-900 ${picture ? '' : 'pr-20'}`}>
            {title}
          </h2>
          <p
            className={`mt-2 text-gray-600 ${
              picture ? 'mb-4 text-sm md:mb-0 md:hidden lg:block' : 'mb-6 text-base'
            }`}
          >
            {text}
          </p>
        </div>
        {picture}
        {children}
      </div>
    </dialog>
  )
}

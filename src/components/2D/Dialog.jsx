import { useEffect, useRef } from 'react'

/** Window on top of the game. The browser keeps the focus in it and closes it with Escape. */
export function Dialog({ title, text, onClose, isSmall, children }) {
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
        isSmall ? 'max-w-lg' : 'max-w-5xl'
      }`}
    >
      <div className="relative p-6 lg:p-8">
        <button
          onClick={onClose}
          className="skip-squircle absolute right-4 top-4 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-800"
        >
          Close
        </button>
        <h2 className="pr-20 font-display text-3xl font-bold text-gray-900">{title}</h2>
        <p className="mb-6 mt-2 text-base text-gray-600">{text}</p>
        {children}
      </div>
    </dialog>
  )
}

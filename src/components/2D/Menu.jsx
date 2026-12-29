import { useEffect } from 'react'
import { useAtom } from 'jotai'
import { goHome, goToStop } from '@/components/3D/ride/journey'
import { STOPS } from '@/components/3D/ride/map'
import { isSidebarOpenedAtom } from '@/atoms/menu.js'

export const Menu = () => {
  const [menuOpened, setMenuOpened] = useAtom(isSidebarOpenedAtom)
  // The chat of a phone shows only with the menu, see the style in index.html
  useEffect(() => {
    document.body.toggleAttribute('data-menu-open', menuOpened)
    return () => document.body.removeAttribute('data-menu-open')
  }, [menuOpened])

  // A click anywhere else closes the menu. The bike cannot move while it is open.
  useEffect(() => {
    if (!menuOpened) return
    const close = () => setMenuOpened(false)
    const handleKeyDown = event => event.key === 'Escape' && close()
    window.addEventListener('click', close)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpened])

  return (
    <>
      <button
        id="menu-button"
        aria-label={menuOpened ? 'Close the menu' : 'Open the menu'}
        aria-expanded={menuOpened}
        onClick={e => {
          e.stopPropagation()
          setMenuOpened(!menuOpened)
        }}
        className={`z-20 focus:outline-lime-700 fixed top-4 p-3 w-12 h-12 rounded-xl ${
          menuOpened
            ? 'scale-75 outline-squircle right-4 md:right-[330px] [&>*]:bg-primary'
            : 'bg-primary right-4'
        }`}
      >
        <div
          className={`bg-white h-0.5 rounded-md w-full transition-all ${
            menuOpened ? 'rotate-45  translate-y-0.5' : ''
          }`}
        />
        <div className={`bg-white h-0.5 rounded-md w-full my-1 ${menuOpened ? 'hidden' : ''}`} />
        <div
          className={`bg-white h-0.5 rounded-md w-full transition-all ${
            menuOpened ? '-rotate-45' : ''
          }`}
        />
      </button>
      <div
        className={`z-10 pointer-events-auto fixed top-0 right-0 bottom-0 max-h-[100vh] bg-gray-50 rounded-none transition-all overflow-hidden flex flex-col justify-between
      ${menuOpened ? 'w-full md:w-80' : 'invisible w-0'}`}
      >
        <div className="mt-10 mb-10 flex align-center justify-center">
          <svg
            className="w-48 [&:hover]:scale-110 transition-all [&:hover]:grayscale"
            viewBox="0 0 200 200"
          >
            <defs>
              <pattern id="squircle" patternUnits="userSpaceOnUse" width="200" height="200">
                <image xlinkHref="/me.jpeg" x="0" y="0" width="200" height="200"></image>
              </pattern>
            </defs>

            <path
              d="M100,200c43.8,0,68.2,0,84.1-15.9C200,168.2,200,143.8,200,100s0-68.2-15.9-84.1C168.2,0,143.8,0,100,0S31.8,0,15.9,15.9C0,31.8,0,56.2,0,100s0,68.2,15.9,84.1C31.8,200,56.2,200,100,200z"
              fill="url(#squircle)"
            />
          </svg>
        </div>
        <div className="flex items-start justify-center flex-col gap-4 px-8 inter">
          <MenuButton label="About" onClick={goHome} />
          {Object.entries(STOPS).map(([name, { label }]) => (
            <MenuButton
              key={name}
              label={label}
              onClick={event => {
                // The Enter key belongs to the stop now, not to this button
                event.currentTarget.blur()
                goToStop(name)
              }}
            />
          ))}
        </div>

        <div className="flex items-center justify-start md:justify-center flex-row gap-4 p-8">
          <a
            href="https://www.linkedin.com/in/jafar-rezaei/"
            target="_blank"
            title="LinkedIn"
            rel="noreferrer"
            className="text-white cursor-pointer"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="#fff"
              aria-label="LinkedIn"
              viewBox="0 0 512 512"
              className="w-9 h-9"
              id="linkedin"
            >
              <rect width="512" height="512" fill="#0077b5" rx="15%"></rect>
              <circle cx="142" cy="138" r="37"></circle>
              <path stroke="#fff" strokeWidth="66" d="M244 194v198M142 194v198"></path>
              <path d="M276 282c0-20 13-40 36-40 24 0 33 18 33 45v105h66V279c0-61-32-89-76-89-34 0-51 19-59 32"></path>
            </svg>
          </a>
          <a
            href="https://github.com/sayjeyhi"
            target="_blank"
            rel="noreferrer"
            title="GitHub"
            className="text-white cursor-pointer"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              aria-label="GitHub"
              viewBox="0 0 512 512"
              className="w-9 h-9"
              id="github"
            >
              <rect width="512" height="512" fill="#1B1817" rx="15%"></rect>
              <path
                fill="#fff"
                d="M335 499c14 0 12 17 12 17H165s-2-17 12-17c13 0 16-6 16-12l-1-50c-71 16-86-28-86-28-12-30-28-37-28-37-24-16 1-16 1-16 26 2 40 26 40 26 22 39 59 28 74 22 2-17 9-28 16-35-57-6-116-28-116-126 0-28 10-51 26-69-3-6-11-32 3-67 0 0 21-7 70 26 42-12 86-12 128 0 49-33 70-26 70-26 14 35 6 61 3 67 16 18 26 41 26 69 0 98-60 120-117 126 10 8 18 24 18 48l-1 70c0 6 3 12 16 12z"
              ></path>
            </svg>
          </a>
          <a
            href="https://x.com/sayjeyhi"
            target="_blank"
            rel="noreferrer"
            title="X (twitter)"
            className="text-white cursor-pointer"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-9 h-9"
              aria-label="Twitter"
              viewBox="0 0 512 512"
              id="twitter"
            >
              <rect width="512" height="512" fill="#1da1f3" rx="15%"></rect>
              <path
                fill="#fff"
                d="M437 152a72 72 0 0 1-40 12 72 72 0 0 0 32-40 72 72 0 0 1-45 17 72 72 0 0 0-122 65 200 200 0 0 1-145-74 72 72 0 0 0 22 94 72 72 0 0 1-32-7 72 72 0 0 0 56 69 72 72 0 0 1-32 1 72 72 0 0 0 67 50 200 200 0 0 1-105 29 200 200 0 0 0 309-179 200 200 0 0 0 35-37"
              ></path>
            </svg>
          </a>
          <a
            href="https://stackoverflow.com/users/4718253/sayjeyhi"
            target="_blank"
            rel="noreferrer"
            title="Stack Overflow"
            className="text-white cursor-pointer"
          >
            <svg
              className="w-9 h-9"
              aria-label="Stack Overflow"
              viewBox="0 0 512 512"
              id="stackoverflow"
            >
              <rect width="512" height="512" fill="#f58025" rx="15%"></rect>
              <path
                fill="none"
                stroke="#fff"
                strokeWidth="30"
                d="M293 89l90 120zm-53 50l115 97zm-41 65l136 64zm-23 69l148 31zm-6 68h150zm-45-44v105h241V297"
              ></path>
            </svg>
          </a>
        </div>
      </div>
    </>
  )
}

export const MenuButton = props => {
  const { label, onClick, className, children } = props

  return (
    <button
      onClick={onClick}
      className={`text-xl text-black cursor-pointer transition-colors ${className}`}
    >
      {children || label}
    </button>
  )
}

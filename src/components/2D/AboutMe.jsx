import { useCursorHandlers } from './Cursor'
import { Section } from './Section'
import { AnimatePresence } from 'framer-motion'
import { useAtomValue, useSetAtom } from 'jotai'
import { startWalk } from '@/components/3D/ride/journey'
import { currentSectionAtom, isSidebarOpenedAtom, showFullInformationAtom } from '@/atoms/menu.js'
import NameWithRandomDarkColors from '@/components/2D/NameWithRandomColors'

export const AboutMeSection = props => {
  const section = useAtomValue(currentSectionAtom)
  const menuOpened = useAtomValue(isSidebarOpenedAtom)
  const cursorHandlers = useCursorHandlers()
  const setShowFullInformation = useSetAtom(showFullInformationAtom)

  return (
    <AnimatePresence>
      {menuOpened || section !== 0 ? (
        <Section key="placeholder" />
      ) : (
        <Section className={`max-w-screen-2xl ${props.className}`} key="me">
          <div className="window" tabIndex={0} onClick={() => setShowFullInformation(true)}>
            <h1 className="leading-none font-light text-xl sm:text-md">
              <span className="bg-white text-gray-700">
                <strong className="font-medium">Hi</strong>, I&apos;m
              </span>
              <br />
              <br />
              <NameWithRandomDarkColors />
              <br />
            </h1>
            <p className="text-xs bg-white sm:text-base md:text-lg lg:text-lg text-gray-700 mt-6 pl-2 border-l-8 border-gray-300 border-opacity-50">
              <span {...cursorHandlers}>A published author with 15+ years in the field,</span>
              <br />
              <span {...cursorHandlers} className="bg-white">
                dedicated to learning, sharing insights,
              </span>
              <br />
              <span {...cursorHandlers}>and building impactful solutions across borders. </span>
              <br />
            </p>

            <button
              onClick={e => {
                e.stopPropagation()
                if (props.ignoreScroll) return
                startWalk()
              }}
              className="inline-flex generic-squircle transform px-2 py-3 font-bold lg:px-6 lg:py-4 mt-5 text-black text-base md:text-lg lg:text-xl active:scale-95 transition-transform"
              {...cursorHandlers}
            >
              Up for a magical twist?
              <div id="mouse-scroll">
                <div className="mouse">
                  <div className="mouse-in"></div>
                </div>
                <div className="arrows">
                  <span className="down-arrow-1"></span>
                  <span className="down-arrow-2"></span>
                  <span className="down-arrow-3"></span>
                </div>
              </div>
            </button>
          </div>
        </Section>
      )}
    </AnimatePresence>
  )
}

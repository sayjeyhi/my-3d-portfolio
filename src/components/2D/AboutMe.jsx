import { Section } from './Section'
import { AnimatePresence } from 'framer-motion'
import { useAtomValue, useSetAtom } from 'jotai'
import { currentSectionAtom, isSidebarOpenedAtom, showFullInformationAtom } from '@/atoms/menu.js'
import NameWithRandomDarkColors from '@/components/2D/NameWithRandomColors'

export const AboutMeSection = props => {
  const section = useAtomValue(currentSectionAtom)
  const menuOpened = useAtomValue(isSidebarOpenedAtom)
  const setShowFullInformation = useSetAtom(showFullInformationAtom)

  return (
    <AnimatePresence>
      {menuOpened || section !== 0 ? (
        <Section key="placeholder" />
      ) : (
        <Section className={`max-w-screen-2xl short:pl-24 ${props.className ?? ''}`} key="me">
          <div className="window" tabIndex={0} onClick={() => setShowFullInformation(true)}>
            <h1 className="leading-none font-light text-xl sm:text-md">
              <span className="bg-white text-gray-700">
                <strong className="font-medium">Hi</strong>, I&apos;m
              </span>
              <br />
              <br className="short:hidden" />
              <NameWithRandomDarkColors />
              <br />
            </h1>
            <p className="text-xs bg-white sm:text-base md:text-lg lg:text-lg text-gray-700 mt-6 short:mt-0 short:text-sm pl-2 border-l-8 border-gray-300 border-opacity-50">
              <span>A published author with 15+ years in the field,</span>
              <br />
              <span className="bg-white">dedicated to learning, sharing insights,</span>
              <br />
              <span>and building impactful solutions across borders. </span>
              <br />
            </p>

            <button
              onClick={e => {
                e.stopPropagation()
                if (props.ignoreScroll) return setShowFullInformation(true)
                props.onStart()
              }}
              className="inline-flex generic-squircle transform px-2 py-3 font-bold lg:px-6 lg:py-4 mt-5 short:mt-1 short:py-1 text-black text-base md:text-lg lg:text-xl active:scale-95 transition-transform"
            >
              {props.ignoreScroll ? 'Read more' : 'Ride through Amsterdam'}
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

import { Cursor } from './Cursor'
import { AboutMeSection } from '@/components/2D/AboutMe'
import { ContactSection } from '@/components/2D/Contact'

import { Section } from './Section'
import { Menu } from './Menu'
import { Scroll } from '@react-three/drei'
import { showFullInformationAtom } from '@/atoms/menu.js'
import { useAtom } from 'jotai'
import { FullInfo } from '@/components/2D/FullInfo.jsx'

export const TwoD = () => {
  const [showFullInformation, setShowFullInformation] = useAtom(showFullInformationAtom)

  return (
    <Scroll html>
      <Menu />
      {showFullInformation ? <FullInfo setShowFullInformation={setShowFullInformation} /> : null}
      <div className="flex flex-col items-center w-screen">
        <AboutMeSection />
        {/* Free screens for the trip from Assendelft to Amsterdam */}
        <Section />
        <Section />
        <Section />
        <Section />
        <ContactSection />
        <Cursor />
      </div>
    </Scroll>
  )
}

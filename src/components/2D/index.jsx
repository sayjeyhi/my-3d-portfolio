import { useAtom, useAtomValue } from 'jotai'
import { showFullInformationAtom } from '@/atoms/menu.js'
import { phaseAtom } from '@/atoms/ride'
import { AboutMeSection } from '@/components/2D/AboutMe'
import { startWalk } from '@/components/3D/ride/journey'
import { FullInfo } from '@/components/2D/FullInfo.jsx'
import { Menu } from './Menu'
import { RideHud } from './RideHud'
import { VisitHud } from './VisitHud'

/** Page on top of the 3D scene. Only its buttons and windows catch the mouse. */
export const TwoD = () => {
  const [showFullInformation, setShowFullInformation] = useAtom(showFullInformationAtom)
  const phase = useAtomValue(phaseAtom)

  return (
    <div
      data-phase={phase}
      className="pointer-events-none fixed inset-0 overflow-hidden [&_.window]:pointer-events-auto [&_[role=dialog]]:pointer-events-auto [&_a]:pointer-events-auto [&_button]:pointer-events-auto"
    >
      {phase !== 'dive' && <AboutMeSection onStart={startWalk} />}
      <RideHud />
      <VisitHud />
      {phase !== 'dive' && <Menu />}
      {showFullInformation && (
        <div className="pointer-events-auto">
          <FullInfo setShowFullInformation={setShowFullInformation} />
        </div>
      )}
    </div>
  )
}

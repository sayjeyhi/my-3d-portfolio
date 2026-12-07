import { useEffect, useRef, useState } from 'react'

/**
 * Embeds one of the catshoulder sites (talks, career, certificates) with ?embed=1.
 * The embedded page posts its content height; the iframe grows to fit it.
 * Messages are accepted only from the iframe's own origin.
 */
export function EmbedFrame({ src, title }) {
  const frameRef = useRef(null)
  const [height, setHeight] = useState(400)

  useEffect(() => {
    const origin = new URL(src).origin
    const onMessage = event => {
      if (event.origin !== origin) return
      if (event.source !== frameRef.current?.contentWindow) return
      if (event.data?.source !== 'catshoulder-embed') return
      setHeight(event.data.height)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [src])

  return (
    <iframe
      ref={frameRef}
      src={`${src}?embed=1`}
      title={title}
      loading="lazy"
      className="w-full border-0"
      style={{ height }}
    />
  )
}

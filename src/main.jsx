import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Safari ignores maximum-scale, so it needs this to stop the pinch zoom
document.addEventListener('gesturestart', event => event.preventDefault())

// A long press on a phone must not start a selection or open the magnifier, except in a text field
const isTextField = ({ target }) => target.closest?.('input, textarea, [contenteditable]')
if (window.matchMedia('(pointer: coarse)').matches) {
  document.addEventListener('selectstart', event => isTextField(event) || event.preventDefault())
  document.addEventListener('contextmenu', event => isTextField(event) || event.preventDefault())
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

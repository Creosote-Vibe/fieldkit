import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { registerSW } from 'virtual:pwa-register'

// autoUpdate: pull a new app-shell version on next load without prompting.
registerSW({ immediate: true })

const app = mount(App, { target: document.getElementById('app')! })

export default app

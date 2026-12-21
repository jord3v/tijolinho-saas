import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { initPwa } from './lib/pwa'
import './styles.css'

initPwa()
createApp(App).use(createPinia()).use(router).mount('#app')

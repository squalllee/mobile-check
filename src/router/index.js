import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { useSessionStore } from '@/stores/session'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/check',
      name: 'check',
      component: () => import('../views/CheckView.vue'),
      beforeEnter: () => {
        const session = useSessionStore()
        if (!session.isActive) return { name: 'home' }
        return true
      },
    },
  ],
})

export default router

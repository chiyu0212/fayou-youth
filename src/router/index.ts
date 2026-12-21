import { createRouter, createWebHashHistory } from 'vue-router'
import AppLayout from '../layouts/AppLayout.vue'

const routes = [
  {
    path: '/',
    component: AppLayout,
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('../views/Dashboard.vue'),
        meta: { title: '首页', group: '总览' }
      },
      {
        path: 'knowledge',
        name: 'knowledge',
        component: () => import('../views/Knowledge.vue'),
        meta: { title: '普法知识库', group: '学习普法' }
      },
      {
        path: 'agent',
        name: 'agent',
        component: () => import('../views/Agent.vue'),
        meta: { title: 'AI普法Agent', group: '智能服务' }
      },
      {
        path: 'document',
        name: 'document',
        component: () => import('../views/DocumentGenerator.vue'),
        meta: { title: '法律文书生成', group: '智能服务' }
      },
      {
        path: 'contract',
        name: 'contract',
        component: () => import('../views/ContractReview.vue'),
        meta: { title: '合同/协议智能审查', group: '智能服务' }
      },
      {
        path: 'cases',
        name: 'cases',
        component: () => import('../views/CaseLibrary.vue'),
        meta: { title: '典型法律案例库', group: '学习普法' }
      },
      {
        path: 'risk',
        name: 'risk',
        component: () => import('../views/RiskWarning.vue'),
        meta: { title: '大学生法律风险预警', group: '风险守护' }
      },
      {
        path: 'classroom',
        name: 'classroom',
        component: () => import('../views/Classroom.vue'),
        meta: { title: '普法小课堂', group: '学习普法' }
      },
      {
        path: 'calendar',
        name: 'calendar',
        component: () => import('../views/LegalCalendar.vue'),
        meta: { title: '法律日历', group: '学习普法' }
      },
      {
        path: 'consult-records',
        name: 'consult-records',
        component: () => import('../views/ConsultationRecords.vue'),
        meta: { title: '法律咨询记录', group: '我的记录' }
      },
      {
        path: 'document-records',
        name: 'document-records',
        component: () => import('../views/DocumentRecords.vue'),
        meta: { title: '文书生成记录', group: '我的记录' }
      },
      {
        path: 'contract-records',
        name: 'contract-records',
        component: () => import('../views/ContractRecords.vue'),
        meta: { title: '合同审查记录', group: '我的记录' }
      },
      {
        path: 'quiz',
        name: 'quiz',
        component: () => import('../views/Quiz.vue'),
        meta: { title: '普法答题/普法测评', group: '学习普法' }
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('../views/Profile.vue'),
        meta: { title: '个人中心', group: '账号' }
      }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})

router.afterEach((to) => {
  document.title = `${to.meta.title || '法佑青年'} · 法佑青年`
})

export default router

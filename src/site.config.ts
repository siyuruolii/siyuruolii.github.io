export interface NavItem {
  label: string;
  href: string;
}

export interface SocialLink {
  label: string;
  href: string;
  key: 'github' | 'rss' | 'email';
}

export interface GiscusConfig {
  enabled: boolean;
  repo: string;
  repoId: string;
  category: string;
  categoryId: string;
  mapping: 'pathname' | 'url' | 'title' | 'og:title';
  lang: string;
}

export interface SiteConfig {
  title: string;
  subtitle: string;
  bannerBadge: string;
  description: string;
  author: string;
  avatar: string;
  bio: string;
  now: string;
  siteUrl: string;
  nav: NavItem[];
  social: SocialLink[];
  giscus: GiscusConfig;
}

export const siteConfig: SiteConfig = {
  title: '墨迹数字花园',
  subtitle: '深海孤歌与技术手记 · 写给代码、架构与日常碎片的安静角落',
  bannerBadge: '潮汐回廊 · 数字花园',
  description: '记录系统架构、前端工程、工具链与日常思考的技术博客与数字花园。',
  author: 'Lin',
  avatar: '/images/avatar-skadi.jpg',
  bio: '独立开发者与系统架构探索者。关注编译器、Web 工程化、极简设计与高效人机交互，在这里记录长文思考、短记碎片与开源项目。',
  now: '正在构建基于 Astro 7 与静态工具链的极简内容出版系统，深入实践局部性原则、清晰模块边界与无依赖客户端增强。',
  siteUrl: 'https://siyuruolii.github.io',
  nav: [
    { label: '首页', href: '/' },
    { label: '文章', href: '/posts' },
    { label: '短记', href: '/notes' },
    { label: '项目', href: '/projects' },
    { label: '关于', href: '/about' },
  ],
  social: [
    { label: 'GitHub', href: 'https://github.com/siyuruolii', key: 'github' },
    { label: 'RSS', href: '/rss.xml', key: 'rss' },
    { label: 'Email', href: 'mailto:hello@example.com', key: 'email' },
  ],
  giscus: {
    enabled: false,
    repo: '',
    repoId: '',
    category: 'Announcements',
    categoryId: '',
    mapping: 'pathname',
    lang: 'zh-CN',
  },
};

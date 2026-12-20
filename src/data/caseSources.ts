export interface CaseSource {
  publisher: string
  credit?: string
  date: string
  title: string
  url: string
}

// 日期是对应网页的发布日期。转载的报道另列原始媒体，不能用网站名代替审理机关。
function courtPage(id: number, date: string, title: string, credit = ''): CaseSource {
  return { publisher: '最高人民法院', title, date, url: `https://www.court.gov.cn/zixun/xiangqing/${id}.html`, credit }
}

function lawReport(path: string, date: string, title: string, credit: string): CaseSource {
  return { publisher: '智慧普法平台', title, date, url: `https://legalinfo.moj.gov.cn/${path}.html`, credit }
}

export const sources: Record<string, CaseSource> = {
  tea: {
    publisher: '云南长安网',
    date: '2024-08-15',
    title: '勤工俭学却被拖欠工资？“法院+社区”协调联动助讨薪',
    url: 'https://www.yncaw.gov.cn/html/2024/ftnw_0815/125313.html'
  },
  basketball: courtPage(408162, '2023-08-02', '人民法院抓实公正与效率践行社会主义核心价值观典型案例'),
  cards: {
    publisher: '最高人民检察院',
    date: '2021-06-23',
    title: '在校学生涉“两卡”犯罪典型案例',
    url: 'https://www.spp.gov.cn/xwfbh/dxal/202106/t20210623_522118.shtml'
  },
  air: lawReport('zxxfyasf/202408/t20240827_504755', '2024-08-27', '租房遭遇甲醛超标 构成违约返还租金', '法治日报'),
  shopping: courtPage(393481, '2023-03-15', '网络消费典型案例'),
  personality: courtPage(
    467511,
    '2025-06-11',
    '依法惩治人被“挂”、脸被“卖”……最高法发布利用网络、信息技术侵害人格权典型案例'
  ),
  tian: {
    publisher: '最高人民法院',
    date: '2014-12-25',
    title: '指导案例38号：田永诉北京科技大学拒绝颁发毕业证、学位证案',
    url: 'https://www.court.gov.cn/shenpan/xiangqing/13222.html'
  },
  injury: {
    publisher: '济南市历下区人民法院',
    credit: '人民法院报',
    date: '2024-04-30',
    title: '学生实习期间摔伤，责任谁来承担？',
    url: 'https://sdcourt.gov.cn/jnanlxqfy/383897/383920/19853597/index.html'
  },
  prepaid: courtPage(459331, '2025-03-14', '事关健身房、美容院、培训机构预付卡纠纷！最高法发布涉预付式消费典型案例'),
  artwork: lawReport('zxxfyasf/202504/t20250423_517956', '2025-04-23', '首例AI文生图不构成作品案判决生效', '法治日报'),
  he: {
    publisher: '最高人民法院',
    date: '2014-12-25',
    title: '指导案例39号：何小强诉华中科技大学拒绝授予学位案',
    url: 'https://www.court.gov.cn/shenpan/xiangqing/13223.html'
  },
  apprentice: lawReport(
    'zhfxfzzx/fzzxyw/202507/t20250717_522738',
    '2025-07-17',
    '学手艺的“培训生”“学徒工”不是“正式员工”？',
    '工人日报'
  ),
  deposit: {
    publisher: '上海市长宁区人民政府',
    credit: '长宁区人民调解协会',
    date: '2025-11-21',
    title: '王某和潘某某房屋租赁合同纠纷调解案',
    url: 'https://www.shcn.gov.cn/col8211/20251121/1301721.html'
  },
  internet: courtPage(112611, '2018-08-16', '最高人民法院发布第一批涉互联网典型案例'),
  hours: courtPage(319151, '2021-08-26', '劳动人事争议典型案例（第二批）'),
  internship: courtPage(450221, '2024-12-19', '最高法发布人民法院台胞权益保障典型案例'),
  portrait: lawReport(
    'zxxfyasf/202507/t20250722_522966',
    '2025-07-22',
    '随手下载的网络图片自己能用吗？法院：构成侵权',
    '中国法院网'
  ),
  recruitment: courtPage(406902, '2023-07-25', '从校门到“牢门”，他们经历了什么？', '人民法院报'),
  sublease: lawReport(
    'pub/sfbzhfx/zxxfyasf/202402/t20240205_494472',
    '2024-02-05',
    '中介收租金后跑路 房东应否退还租金',
    '法治日报'
  ),
  injunction: courtPage(512041, '2026-09-16', '最高人民法院发布人民法院网络法治典型案例'),
  bullying: courtPage(485581, '2026-01-04', '最高人民法院发布“家庭教育指导令”司法适用典型案例'),
  app: lawReport(
    'zhfxfzzx/fzzxyw/202506/t20250617_521102',
    '2025-06-17',
    '最高人民法院发布网络消费民事典型案例',
    '最高人民法院网站'
  ),
  identity: {
    publisher: '最高人民检察院',
    credit: '检察日报',
    date: '2022-03-23',
    title: '浙江杭州钱塘区：办理侵犯公民个人信息案，以案示警开展普法教育',
    url: 'https://www.spp.gov.cn/spp/jcgyssqmtkwzn/202203/t20220323_562519.shtml'
  },
  rebate: {
    publisher: '湖北省公安厅',
    credit: '人民公安报',
    date: '2021-08-31',
    title: '警惕针对学生群体实施的电诈犯罪',
    url: 'https://gat.hubei.gov.cn/zfxxgk/fdzdgknr/qtzdgknr/hygq/202108/t20210831_3729639.shtml'
  }
}

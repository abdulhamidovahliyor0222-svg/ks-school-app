// Catalog of Korean universities with international students.
// Only the `ks` adapter is implemented and allowed to attempt a portal login.
// Other schools are listed for the picker / waitlist. Do not invent login adapters.
export const REGION_ORDER = ["busan", "gyeongnam", "seoul", "gyeonggi", "daejeon", "daegu", "honam", "gangwon", "jeju"];
export const UNIVERSITIES = [
  {id: "ks", nameEn: "Kyungsung University", nameKo: "경성대학교", region: "busan", ready: true, adapter: "ks", portalUrl: "https://portal.ks.ac.kr", eclassUrl: "https://eclass.ks.ac.kr"},
  {id: "pnu", nameEn: "Pusan National University", nameKo: "부산대학교", region: "busan", ready: false, adapter: null},
  {id: "pknu", nameEn: "Pukyong National University", nameKo: "부경대학교", region: "busan", ready: false, adapter: null},
  {id: "kmou", nameEn: "Korea Maritime & Ocean University", nameKo: "한국해양대학교", region: "busan", ready: false, adapter: null},
  {id: "donga", nameEn: "Dong-A University", nameKo: "동아대학교", region: "busan", ready: false, adapter: null},
  {id: "deu", nameEn: "Dong-Eui University", nameKo: "동의대학교", region: "busan", ready: false, adapter: null},
  {id: "bufs", nameEn: "Busan University of Foreign Studies", nameKo: "부산외국어대학교", region: "busan", ready: false, adapter: null},
  {id: "silla", nameEn: "Silla University", nameKo: "신라대학교", region: "busan", ready: false, adapter: null},
  {id: "tu", nameEn: "Tongmyong University", nameKo: "동명대학교", region: "busan", ready: false, adapter: null},
  {id: "kosin", nameEn: "Kosin University", nameKo: "고신대학교", region: "busan", ready: false, adapter: null},
  {id: "ysu", nameEn: "Youngsan University", nameKo: "영산대학교", region: "busan", ready: false, adapter: null},
  {id: "gnu", nameEn: "Gyeongsang National University", nameKo: "경상국립대학교", region: "gyeongnam", ready: false, adapter: null},
  {id: "kyungnam", nameEn: "Kyungnam University", nameKo: "경남대학교", region: "gyeongnam", ready: false, adapter: null},
  {id: "changwon", nameEn: "Changwon National University", nameKo: "창원대학교", region: "gyeongnam", ready: false, adapter: null},
  {id: "inje", nameEn: "Inje University", nameKo: "인제대학교", region: "gyeongnam", ready: false, adapter: null},
  {id: "ulsan", nameEn: "University of Ulsan", nameKo: "울산대학교", region: "gyeongnam", ready: false, adapter: null},
  {id: "unist", nameEn: "UNIST", nameKo: "울산과학기술원", region: "gyeongnam", ready: false, adapter: null},
  {id: "snu", nameEn: "Seoul National University", nameKo: "서울대학교", region: "seoul", ready: false, adapter: null},
  {id: "yonsei", nameEn: "Yonsei University", nameKo: "연세대학교", region: "seoul", ready: false, adapter: null},
  {id: "korea", nameEn: "Korea University", nameKo: "고려대학교", region: "seoul", ready: false, adapter: null},
  {id: "skku", nameEn: "Sungkyunkwan University", nameKo: "성균관대학교", region: "seoul", ready: false, adapter: null},
  {id: "hanyang", nameEn: "Hanyang University", nameKo: "한양대학교", region: "seoul", ready: false, adapter: null},
  {id: "sogang", nameEn: "Sogang University", nameKo: "서강대학교", region: "seoul", ready: false, adapter: null},
  {id: "cau", nameEn: "Chung-Ang University", nameKo: "중앙대학교", region: "seoul", ready: false, adapter: null},
  {id: "khu", nameEn: "Kyung Hee University", nameKo: "경희대학교", region: "seoul", ready: false, adapter: null},
  {id: "hufs", nameEn: "Hankuk University of Foreign Studies", nameKo: "한국외국어대학교", region: "seoul", ready: false, adapter: null},
  {id: "konkuk", nameEn: "Konkuk University", nameKo: "건국대학교", region: "seoul", ready: false, adapter: null},
  {id: "dongguk", nameEn: "Dongguk University", nameKo: "동국대학교", region: "seoul", ready: false, adapter: null},
  {id: "hongik", nameEn: "Hongik University", nameKo: "홍익대학교", region: "seoul", ready: false, adapter: null},
  {id: "ewha", nameEn: "Ewha Womans University", nameKo: "이화여자대학교", region: "seoul", ready: false, adapter: null},
  {id: "sookmyung", nameEn: "Sookmyung Women's University", nameKo: "숙명여자대학교", region: "seoul", ready: false, adapter: null},
  {id: "kookmin", nameEn: "Kookmin University", nameKo: "국민대학교", region: "seoul", ready: false, adapter: null},
  {id: "sejong", nameEn: "Sejong University", nameKo: "세종대학교", region: "seoul", ready: false, adapter: null},
  {id: "soongsil", nameEn: "Soongsil University", nameKo: "숭실대학교", region: "seoul", ready: false, adapter: null},
  {id: "uos", nameEn: "University of Seoul", nameKo: "서울시립대학교", region: "seoul", ready: false, adapter: null},
  {id: "seoultech", nameEn: "Seoul National University of Science and Technology", nameKo: "서울과학기술대학교", region: "seoul", ready: false, adapter: null},
  {id: "kwangwoon", nameEn: "Kwangwoon University", nameKo: "광운대학교", region: "seoul", ready: false, adapter: null},
  {id: "myongji", nameEn: "Myongji University", nameKo: "명지대학교", region: "seoul", ready: false, adapter: null},
  {id: "sungshin", nameEn: "Sungshin Women's University", nameKo: "성신여자대학교", region: "seoul", ready: false, adapter: null},
  {id: "hansung", nameEn: "Hansung University", nameKo: "한성대학교", region: "seoul", ready: false, adapter: null},
  {id: "inha", nameEn: "Inha University", nameKo: "인하대학교", region: "gyeonggi", ready: false, adapter: null},
  {id: "inu", nameEn: "Incheon National University", nameKo: "인천대학교", region: "gyeonggi", ready: false, adapter: null},
  {id: "gachon", nameEn: "Gachon University", nameKo: "가천대학교", region: "gyeonggi", ready: false, adapter: null},
  {id: "ajou", nameEn: "Ajou University", nameKo: "아주대학교", region: "gyeonggi", ready: false, adapter: null},
  {id: "dankook", nameEn: "Dankook University", nameKo: "단국대학교", region: "gyeonggi", ready: false, adapter: null},
  {id: "hanyang-erica", nameEn: "Hanyang University ERICA", nameKo: "한양대학교 ERICA", region: "gyeonggi", ready: false, adapter: null},
  {id: "hufs-global", nameEn: "HUFS Global Campus", nameKo: "한국외국어대학교 글로벌캠퍼스", region: "gyeonggi", ready: false, adapter: null},
  {id: "kyonggi", nameEn: "Kyonggi University", nameKo: "경기대학교", region: "gyeonggi", ready: false, adapter: null},
  {id: "suwon", nameEn: "University of Suwon", nameKo: "수원대학교", region: "gyeonggi", ready: false, adapter: null},
  {id: "catholic", nameEn: "The Catholic University of Korea", nameKo: "가톨릭대학교", region: "gyeonggi", ready: false, adapter: null},
  {id: "kaist", nameEn: "KAIST", nameKo: "한국과학기술원", region: "daejeon", ready: false, adapter: null},
  {id: "cnu", nameEn: "Chungnam National University", nameKo: "충남대학교", region: "daejeon", ready: false, adapter: null},
  {id: "hanbat", nameEn: "Hanbat National University", nameKo: "한밭대학교", region: "daejeon", ready: false, adapter: null},
  {id: "woosong", nameEn: "Woosong University", nameKo: "우송대학교", region: "daejeon", ready: false, adapter: null},
  {id: "paichai", nameEn: "Pai Chai University", nameKo: "배재대학교", region: "daejeon", ready: false, adapter: null},
  {id: "cbnu", nameEn: "Chungbuk National University", nameKo: "충북대학교", region: "daejeon", ready: false, adapter: null},
  {id: "sch", nameEn: "Soonchunhyang University", nameKo: "순천향대학교", region: "daejeon", ready: false, adapter: null},
  {id: "kongju", nameEn: "Kongju National University", nameKo: "국립공주대학교", region: "daejeon", ready: false, adapter: null},
  {id: "konyang", nameEn: "Konyang University", nameKo: "건양대학교", region: "daejeon", ready: false, adapter: null},
  {id: "koreatech", nameEn: "Korea University of Technology and Education", nameKo: "한국기술교육대학교", region: "daejeon", ready: false, adapter: null},
  {id: "hoseo", nameEn: "Hoseo University", nameKo: "호서대학교", region: "daejeon", ready: false, adapter: null},
  {id: "knu", nameEn: "Kyungpook National University", nameKo: "경북대학교", region: "daegu", ready: false, adapter: null},
  {id: "keimyung", nameEn: "Keimyung University", nameKo: "계명대학교", region: "daegu", ready: false, adapter: null},
  {id: "yeungnam", nameEn: "Yeungnam University", nameKo: "영남대학교", region: "daegu", ready: false, adapter: null},
  {id: "daegu", nameEn: "Daegu University", nameKo: "대구대학교", region: "daegu", ready: false, adapter: null},
  {id: "dgist", nameEn: "DGIST", nameKo: "대구경북과학기술원", region: "daegu", ready: false, adapter: null},
  {id: "cu", nameEn: "Daegu Catholic University", nameKo: "대구가톨릭대학교", region: "daegu", ready: false, adapter: null},
  {id: "handong", nameEn: "Handong Global University", nameKo: "한동대학교", region: "daegu", ready: false, adapter: null},
  {id: "postech", nameEn: "POSTECH", nameKo: "포항공과대학교", region: "daegu", ready: false, adapter: null},
  {id: "chonnam", nameEn: "Chonnam National University", nameKo: "전남대학교", region: "honam", ready: false, adapter: null},
  {id: "chosun", nameEn: "Chosun University", nameKo: "조선대학교", region: "honam", ready: false, adapter: null},
  {id: "gist", nameEn: "GIST", nameKo: "광주과학기술원", region: "honam", ready: false, adapter: null},
  {id: "jbnu", nameEn: "Jeonbuk National University", nameKo: "전북대학교", region: "honam", ready: false, adapter: null},
  {id: "wonkwang", nameEn: "Wonkwang University", nameKo: "원광대학교", region: "honam", ready: false, adapter: null},
  {id: "mokpo", nameEn: "Mokpo National University", nameKo: "목포대학교", region: "honam", ready: false, adapter: null},
  {id: "kangwon", nameEn: "Kangwon National University", nameKo: "강원대학교", region: "gangwon", ready: false, adapter: null},
  {id: "hallym", nameEn: "Hallym University", nameKo: "한림대학교", region: "gangwon", ready: false, adapter: null},
  {id: "yonsei-mirae", nameEn: "Yonsei University Mirae Campus", nameKo: "연세대학교 미래캠퍼스", region: "gangwon", ready: false, adapter: null},
  {id: "gwnu", nameEn: "Gangneung-Wonju National University", nameKo: "강릉원주대학교", region: "gangwon", ready: false, adapter: null},
  {id: "cku", nameEn: "Catholic Kwandong University", nameKo: "가톨릭관동대학교", region: "gangwon", ready: false, adapter: null},
  {id: "jejunu", nameEn: "Jeju National University", nameKo: "제주대학교", region: "jeju", ready: false, adapter: null}
];

const BY_ID = new Map(UNIVERSITIES.map(u => [u.id, u]));
export function getUniversity(id) { return BY_ID.get(String(id || '')) || null; }
export function isUniversityReady(id) {
  const u = getUniversity(id);
  return !!(u && u.ready && u.adapter === 'ks');
}
export function universitiesPublic() {
  return UNIVERSITIES.map(({ id, nameEn, nameKo, region, ready }) => ({ id, nameEn, nameKo, region, ready }));
}
export function searchUniversities(q) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return UNIVERSITIES.slice();
  return UNIVERSITIES.filter(u => u.nameEn.toLowerCase().includes(s) || u.nameKo.includes(q) || u.id.toLowerCase().includes(s));
}

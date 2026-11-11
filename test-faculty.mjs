import fs from 'node:fs';
import vm from 'node:vm';

let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log('  FAIL', m); } else console.log('  ok  ', m); };

const src = fs.readFileSync('public/faculty.js', 'utf8');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(src, ctx);
const F = ctx.KSFaculty;
ok(!!F, 'KSFaculty exported');

F.setDirectory([
  {
    names: ['나일주드러디', 'Niall Jude Ruddy'],
    email: 'niall.ruddy@proton.me',
    dept: '창의인재대학',
    sources: ['https://kscms.ks.ac.kr/chr/CMS/ProfessorMgr/list.do?mCode=MN077']
  },
  {
    names: ['Si Thu Phyo'],
    email: 'sithuphyo.boss@gmail.com',
    dept: 'Global College',
    sources: ['https://kscms.ks.ac.kr/gc/CMS/ProfessorMgr/list.do?mCode=MN061']
  },
  {
    names: ['Sandy Kyunghwa Nam-Jo', 'Nam Gyeong-hwa', '남경화'],
    email: null,
    emails: ['sandynamjo@ks.ac.kr', 'sandynamjo2@kyungsung.ac.kr'],
    conflict: true,
    sources: [
      'https://kscms.ks.ac.kr/gc/CMS/ProfessorMgr/list.do?mCode=MN055',
      'https://kscms.ks.ac.kr/gs/CMS/Contents/Contents.do?mCode=MN027'
    ]
  },
  {
    names: ['리차드'],
    email: 'selects98@hotmail.com',
    sources: ['https://kscms.ks.ac.kr/chr/CMS/ProfessorMgr/list.do?mCode=MN077']
  },
  {
    names: ['스톰리드', 'Storm Reid'],
    email: 'stormreid29@gmail.com',
    sources: ['https://kscms.ks.ac.kr/chr/CMS/ProfessorMgr/list.do?mCode=MN077']
  },
  {
    names: ['얼리드', 'Earl Lionel Reid', 'Earl Reid'],
    email: 'earljr@ks.ac.kr',
    sources: ['https://kscms.ks.ac.kr/htm/CMS/ProfessorMgr/list.do?mCode=MN022']
  }
]);

ok(F.officialEmail(' niall.ruddy@proton.me ') === 'niall.ruddy@proton.me', 'officialEmail trims and lowercases');
ok(!F.officialEmail('not-an-email'), 'officialEmail rejects non-emails');
ok(!F.officialEmail('name@ks.ac.kr@x'), 'officialEmail rejects broken addresses');
ok(!F.isPlausibleProfessorName('The input is empty. Please provide the text to translate.'), 'garbage translation text is not a name');
ok(!F.isPlausibleProfessorName('Student Election'), 'Student Election is not a name');
ok(F.isPlausibleProfessorName('Campbell Richard'), 'Campbell Richard is a name');

ok(F.sameProfessorName('Niall Jude Ruddy', '나일주드러디'), 'Niall matches official Korean listing');
ok(F.sameProfessorName('Nailjudeureodi', '나일주드러디'), 'machine romanization matches 나일주드러디');
ok(F.sameProfessorName('Niall Jude Ruddy', 'Nailjudeureodi'), 'English name matches attendance romanization');
ok(F.sameProfessorName('Sandy Kyunghwa Nam-Jo', 'Nam Gyeong-hwa', { sameCourse: true }), 'Nam Gyeong-hwa merges with Sandy on the same course');
ok(F.sameProfessorName('Campbell Richard', 'Richard', { sameCourse: true }), 'short attendance name Richard merges on the same course');
ok(!F.sameProfessorName('Campbell Richard', '리차드'), 'Campbell Richard does not equal a listing that only says 리차드');
ok(!F.sameProfessorName('Earl Lionel Reid', '스톰리드'), 'Earl Lionel Reid is not Storm Reid');
ok(!F.sameProfessorName('Earl Lionel Reid', 'Storm Reid'), 'Earl Lionel Reid is not Storm Reid (English)');

const niall = F.matchProfessorEmail('Niall Jude Ruddy');
ok(niall && niall.email === 'niall.ruddy@proton.me', 'Niall email comes from the official listing');
ok(F.matchProfessorEmail('Nailjudeureodi') && F.matchProfessorEmail('Nailjudeureodi').email === 'niall.ruddy@proton.me', 'romanized attendance name still gets Niall’s official email');

const si = F.matchProfessorEmail('Si Thu Phyo');
ok(si && si.email === 'sithuphyo.boss@gmail.com', 'Si Thu Phyo email comes from the official listing');

ok(!F.matchProfessorEmail('Sandy Kyunghwa Nam-Jo'), 'Sandy is not auto-filled when official pages disagree');
ok(!F.matchProfessorEmail('Campbell Richard'), 'Campbell Richard is not filled from a 리차드-only listing');
ok(!F.matchProfessorEmail('Richard'), 'a single given name Richard is not enough to fill an email');
ok(F.matchProfessorEmail('Earl Lionel Reid') && F.matchProfessorEmail('Earl Lionel Reid').email === 'earljr@ks.ac.kr', 'Earl Lionel Reid email comes from the official 얼리드 listing');
ok(!F.matchProfessorEmail('Alessandro Vesprini'), 'Alessandro Vesprini has no verified directory email');
ok(!F.matchProfessorEmail('Prof. Kim'), 'no guessed name@ks.ac.kr for an unknown professor');

const dataPath = 'public/faculty-data.js';
if (fs.existsSync(dataPath)) {
  vm.runInContext(fs.readFileSync(dataPath, 'utf8'), ctx);
  const live = ctx.KSFaculty.directory;
  ok(Array.isArray(live) && live.length > 0, 'faculty-data.js loads a directory');
  const again = ctx.KSFaculty.matchProfessorEmail('Niall Jude Ruddy');
  ok(again && again.email === 'niall.ruddy@proton.me', 'live directory still matches Niall');
  const si2 = ctx.KSFaculty.matchProfessorEmail('Si Thu Phyo');
  ok(si2 && si2.email === 'sithuphyo.boss@gmail.com', 'live directory still matches Si Thu Phyo');
  ok(!ctx.KSFaculty.matchProfessorEmail('Campbell Richard'), 'live directory does not guess Campbell’s email');
  ok(!ctx.KSFaculty.matchProfessorEmail('Alessandro Vesprini'), 'live directory does not guess Vesprini’s email');
  ok(!ctx.KSFaculty.matchProfessorEmail('Sandy Kyunghwa Nam-Jo'), 'live directory leaves Sandy empty when emails conflict');
  const earl = ctx.KSFaculty.matchProfessorEmail('Earl Lionel Reid');
  ok(earl && earl.email === 'earljr@ks.ac.kr', 'live directory matches Earl Lionel Reid from the official 얼리드 listing');
  ok(ctx.KSFaculty.matchProfessorEmail('얼리드') && ctx.KSFaculty.matchProfessorEmail('얼리드').email === 'earljr@ks.ac.kr', 'Korean 얼리드 listing matches Earl');
  for (const p of live) {
    if (p.email && !ctx.KSFaculty.officialEmail(p.email)) { fails++; checks++; console.log('  FAIL bad directory email', p); }
    if (!p.conflict && p.email && !(p.sources || []).length) { fails++; checks++; console.log('  FAIL email without source', p.names); }
  }
  ok(true, 'directory emails have sources and valid shapes');
  const names = ['Niall Jude Ruddy', 'Nailjudeureodi', 'Si Thu Phyo', 'Earl Lionel Reid', '얼리드', 'Campbell Richard', 'Alessandro Vesprini', 'Sandy Kyunghwa Nam-Jo', 'Richard', 'Nam Gyeong-hwa', 'Storm Reid', 'Prof. Kim'];
  const t0 = Date.now();
  for (let i = 0; i < 5; i++) {
    for (const n of names) {
      ctx.KSFaculty.matchProfessorEmail(n);
      ctx.KSFaculty.sameProfessorName(n, 'Niall Jude Ruddy', { sameCourse: true });
      ctx.KSFaculty.sameProfessorName(n, 'Richard', { sameCourse: true });
    }
  }
  const ms = Date.now() - t0;
  ok(ms < 400, 'matching 12 names × 5 against the live directory is fast (' + ms + 'ms)');
}

console.log('\n' + checks + ' faculty checks, ' + fails + ' failed');
if (fails) process.exit(1);
